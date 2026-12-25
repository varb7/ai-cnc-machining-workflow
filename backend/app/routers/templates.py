"""Templates for simple parts: their routes (the shop may change them) and the estimate for a size."""

from datetime import datetime
from math import inf

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..services import templates as t
from ..services.progress import progress
from .shop import DB

router = APIRouter(prefix="/api", tags=["templates"])


def _route(db: Session, kind: str) -> tuple[list[dict], bool]:
    row = db.get(models.PartTemplate, kind)
    return (row.route, True) if row else (t.ROUTES[kind], False)


def _template(db: Session, kind: str) -> schemas.Template:
    route, changed = _route(db, kind)
    dims = [schemas.TemplateDim(key=k, label=label, required=r) for k, label, r in t.DIMS[kind]]
    return schemas.Template(kind=kind, name=t.NAMES[kind], dims=dims, route=route, changed=changed)


@router.get("/templates", response_model=list[schemas.Template])
def list_templates(db: DB):
    return [_template(db, kind) for kind in t.DIMS]


@router.put("/templates/{kind}", response_model=schemas.Template)
def set_route(kind: schemas.TemplateKind, body: schemas.TemplateRoute, db: DB):
    row = db.get(models.PartTemplate, kind) or models.PartTemplate(kind=kind)
    row.route = [o.model_dump() for o in body.route]
    db.add(row)
    db.commit()
    return _template(db, kind)


@router.delete("/templates/{kind}", status_code=204)
def reset_route(kind: schemas.TemplateKind, db: DB):
    """Back to the built-in route."""
    row = db.get(models.PartTemplate, kind)
    if row:
        db.delete(row)
        db.commit()
    return Response(status_code=204)


def _machine(machines: list[models.Machine], mtype: str, sh: t.Shape, bar: float):
    """The smallest active machine of the type that takes the part; bar-fed lathes first.
    A limit the machine record leaves out is taken as no limit."""
    dia, length = sh.max_dia, sh.length

    def env(m, k):
        return m.envelope.get(k, inf)

    fits = [m for m in machines if m.type == mtype and m.active]
    if mtype == "lathe":
        fits = [
            m for m in fits if env(m, "max_turn_dia") >= dia and env(m, "max_turn_len") >= length
        ]

        def bar_fed(m):
            return "bar_feeder" in m.options and m.envelope.get("bar_capacity", 0) >= bar

        fits.sort(key=lambda m: (not bar_fed(m), env(m, "max_turn_dia"), m.id))
        if not fits:
            return "", f"No active lathe turns Ø{dia:g} × {length:g} mm"
        if bar_fed(fits[0]):
            return fits[0].id, f"The smallest lathe that takes Ø{bar:g} bar"
        return fits[0].id, f"The smallest lathe that turns Ø{dia:g}"
    fits = [m for m in fits if min(env(m, "x"), env(m, "y")) >= dia and env(m, "z") >= length + 100]
    fits.sort(key=lambda m: (env(m, "x") * env(m, "y"), m.id))
    kind = mtype.upper()
    if not fits:
        return "", f"No active {kind} takes a part Ø{dia:g} × {length:g} mm"
    return fits[0].id, f"The smallest {kind} that takes Ø{dia:g}"


def _tuning(db: Session, kind: str) -> schemas.Tuning:
    """Compare real logged times with the rules' times on earlier jobs made from a template."""
    now = datetime.now()
    by_scope: dict[str, tuple[list, list, set]] = {
        "template": ([], [], set()),
        "shop": ([], [], set()),
    }
    for job in db.scalars(select(models.Job).where(models.Job.template.is_not(None))):
        rule = job.template.get("rule", [])
        if len(rule) != len(job.operations):
            continue  # the planner changed the route: the rules' times no longer line up with it
        for op, r in zip(job.operations, rule, strict=False):
            pr = progress(op, job.quantity, now)
            for scope in ("template", "shop") if job.template.get("kind") == kind else ("shop",):
                setups, cycles, jobs = by_scope[scope]
                if pr.actual_setup_min is not None:
                    setups.append((pr.actual_setup_min, r["setup_min"]))
                    jobs.add(job.id)
                if pr.actual_cycle_min is not None:
                    cycles.append((pr.actual_cycle_min, r["cycle_min"]))
                    jobs.add(job.id)
    for scope, (setups, cycles, jobs) in by_scope.items():
        if jobs:
            return schemas.Tuning(
                scope=scope,
                jobs=len(jobs),
                setup_factor=t.tuning(setups) or 1.0,
                cycle_factor=t.tuning(cycles) or 1.0,
            )
    return schemas.Tuning(scope="none", jobs=0, setup_factor=1.0, cycle_factor=1.0)


def _pct(f: float) -> str:
    p = round((f - 1) * 100)
    return "the same as the rules" if p == 0 else f"{abs(p)}% {'longer' if p > 0 else 'shorter'}"


@router.post("/templates/{kind}/estimate", response_model=schemas.Estimate)
def estimate(kind: schemas.TemplateKind, body: schemas.EstimateIn, db: DB):
    """Shape, stock, route with machines, and times for one part of the given sizes."""
    route, _ = _route(db, kind)
    try:
        dims = {k: v for k, v in body.dims.items() if v is not None}
        times, sh, w = t.rule_times(kind, dims, body.material, route)
    except t.SizeError as e:
        raise HTTPException(422, [{"loc": ["body", "dims", e.field], "msg": str(e)}]) from None
    cls = t.material_class(body.material)
    label = t.MATERIALS[cls][0]
    bar, bar_len = t.stock(sh)
    tune = _tuning(db, kind)
    machines = list(db.scalars(select(models.Machine)))
    ops = []
    for o, (rule_setup, rule_cycle) in zip(route, times, strict=True):
        mid, why = _machine(machines, o["machine_type"], sh, bar)
        ops.append(
            schemas.EstimateOp(
                name=o["name"],
                machine_type=o["machine_type"],
                machine_id=mid,
                machine_note=why,
                setup_min=round(rule_setup * tune.setup_factor),
                cycle_min=round(rule_cycle * tune.cycle_factor, 1),
                rule_setup_min=rule_setup,
                rule_cycle_min=round(rule_cycle, 4),
            )
        )

    note = f"Times from cutting rules for {label}"
    name = t.NAMES[kind].lower()
    if tune.scope == "none":
        note += ", not tuned yet: no job made from a template has been logged on the floor."
    else:
        whose = (
            f"{tune.jobs} logged {name} {'job' if tune.jobs == 1 else 'jobs'}"
            if tune.scope == "template"
            else f"{tune.jobs} logged {'job' if tune.jobs == 1 else 'jobs'} from other templates "
            f"(none from {name} yet)"
        )
        note += (
            f", tuned by {whose}: real cycles took {_pct(tune.cycle_factor)}, "
            f"setups {_pct(tune.setup_factor)}."
        )
    material = body.material.strip()
    if not material:
        note += " No material entered, so it is timed as carbon steel."
    elif not t.material_known(material):
        note += f" ‘{material}’ is not a material the rules know, so it is timed as carbon steel."
    return schemas.Estimate(
        kind=kind,
        material_class=cls,
        material_label=label,
        dia_mm=sh.max_dia,
        length_mm=sh.length,
        stock_dia_mm=bar,
        stock_length_mm=bar_len,
        removed_cm3=round(w.removed_cm3, 1),
        segments=sh.segments,
        holes=sh.holes,
        operations=ops,
        tuning=tune,
        note=note,
    )
