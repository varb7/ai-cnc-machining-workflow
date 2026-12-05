"""Backplot a lathe program on one machine (the work is in services/backplot.py)."""

from fastapi import APIRouter, HTTPException

from .. import files, models, schemas
from ..services import backplot as bp
from .shop import DB

router = APIRouter(prefix="/api/backplot", tags=["backplot"])


def machine_for(row: models.Machine) -> bp.Machine:
    m = schemas.Machine.model_validate(row)
    dia = m.envelope.get("max_turn_dia")
    return bp.Machine(
        id=m.id,
        max_rpm=m.spindle.max_rpm,
        rapid_mm_min=m.motion.rapid_mm_min,
        tool_change_s=m.motion.tool_change_s,
        max_dia=dia,
        max_len=m.envelope.get("max_turn_len"),
        calculator_input=m.controller.calculator_input,
        home=(dia or 300.0, 150.0),
    )


@router.post("", response_model=schemas.BackplotResult)
def run(body: schemas.BackplotRequest, db: DB):
    if (body.program is None) == (body.file_id is None):
        raise HTTPException(422, "Send the program as text or name a program file, one of the two")
    program = body.program
    if body.file_id is not None:
        f = db.get(models.PartFile, body.file_id)
        if not f or not (path := files.FILES_DIR / f.path).exists():
            raise HTTPException(404, "That program file is no longer in the file store")
        if f.size > 2_000_000:
            raise HTTPException(413, f"{f.name} is too long to backplot (over 2 MB)")
        raw = path.read_bytes()
        try:
            program = raw.decode("utf-8")
        except UnicodeDecodeError:
            program = raw.decode("latin-1")  # older controls save in a single-byte code page
    row = db.get(models.Machine, body.machine_id)
    if not row:
        raise HTTPException(404, f"No machine {body.machine_id}")
    if row.type != "lathe":
        raise HTTPException(
            422, f"The backplot reads lathe programs for now; {row.id} is a {row.type.upper()}"
        )
    r = bp.backplot(program or "", machine_for(row))
    return schemas.BackplotResult(
        machine_id=row.id,
        complete=r.complete,
        total_s=r.total_s,
        cut_s=r.cut_s,
        rapid_s=r.rapid_s,
        other_s=r.other_s,
        tools=r.tools,
        lines=r.lines,
        problems=[schemas.BackplotProblem(**p.__dict__) for p in r.problems],
        # rounded to a micron: the drawing needs no more, and a long program stays small to send
        moves=[
            schemas.BackplotMove(
                kind=m.kind,
                line=m.line,
                tool=m.tool,
                seconds=round(m.seconds, 4),
                pts=[(round(x, 4), round(z, 4)) for x, z in m.pts],
                pitch=m.pitch,
            )
            for m in r.moves
        ],
    )
