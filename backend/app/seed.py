"""Made-up sample shop for development and tests. Run: uv run python -m app.seed

Adds data only to an empty database, so it never overwrites real shop data.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models, schemas
from .db import SessionLocal

LATHE = {"make": "fanuc", "dialect": "fanuc_t"}
MILL = {"make": "fanuc", "dialect": "fanuc_m"}

MACHINES = [
    schemas.Machine(
        id="L-1",
        name="Lathe 1",
        type="lathe",
        controller={**LATHE, "model": "0i-TF"},
        envelope={"max_turn_dia": 300, "max_turn_len": 500, "bar_capacity": 52},
        spindle={"max_rpm": 4500, "power_kw": 11},
        tooling={"stations": 12},
        options=["bar_feeder"],
    ),
    schemas.Machine(
        id="L-2",
        name="Lathe 2",
        type="lathe",
        controller={**LATHE, "model": "0i-TF Plus"},
        envelope={"max_turn_dia": 300, "max_turn_len": 500, "bar_capacity": 52},
        spindle={"max_rpm": 4500, "power_kw": 11},
        tooling={"stations": 12, "live_tools": True},
        options=["bar_feeder", "c_axis"],
    ),
    schemas.Machine(
        id="L-3",
        name="Lathe 3 (small)",
        type="lathe",
        controller={**LATHE, "model": "0i-TF"},
        envelope={"max_turn_dia": 210, "max_turn_len": 300, "bar_capacity": 42},
        spindle={"max_rpm": 6000, "power_kw": 7.5},
        tooling={"stations": 8},
        options=["bar_feeder"],
    ),
    schemas.Machine(
        id="L-4",
        name="Lathe 4 (large)",
        type="lathe",
        controller={**LATHE, "model": "0i-TD"},
        envelope={"max_turn_dia": 450, "max_turn_len": 800, "bar_capacity": 65},
        spindle={"max_rpm": 3000, "power_kw": 15},
        tooling={"stations": 10},
    ),
    schemas.Machine(
        id="V-1",
        name="VMC 1",
        type="vmc",
        controller={**MILL, "model": "0i-MF"},
        envelope={"x": 850, "y": 500, "z": 510},
        spindle={"max_rpm": 10000, "power_kw": 11},
        tooling={"stations": 24},
        options=["4th_axis"],
    ),
    schemas.Machine(
        id="V-2",
        name="VMC 2",
        type="vmc",
        controller={**MILL, "model": "0i-MF"},
        envelope={"x": 600, "y": 400, "z": 450},
        spindle={"max_rpm": 8000, "power_kw": 7.5},
        tooling={"stations": 20},
    ),
]

OPERATORS = [
    schemas.OperatorFields(name="Ravi K.", shift=1, setup_types=["lathe"]),
    schemas.OperatorFields(name="Anita M.", shift=1, setup_types=["lathe", "vmc"]),
    schemas.OperatorFields(name="Imran S.", shift=1, setup_types=["vmc"]),
    schemas.OperatorFields(name="Deepak R.", shift=2, setup_types=["lathe"]),
    schemas.OperatorFields(name="Suresh P.", shift=2, setup_types=["lathe", "vmc"]),
]

CALENDAR = schemas.Calendar(
    shifts_per_day=2,
    first_shift_start="08:00",
    hours_per_shift=8,
    efficiency_pct=80,
    working_days=["mon", "tue", "wed", "thu", "fri", "sat"],
    machines_per_operator=2,
)


def seed(db: Session) -> bool:
    """Fill an empty shop. Returns False and changes nothing if any shop data exists."""
    has_data = any(
        db.scalars(select(m).limit(1)).first()
        for m in (models.Machine, models.Operator, models.ShopCalendar)
    )
    if has_data:
        return False
    db.add_all(models.Machine(**m.model_dump()) for m in MACHINES)
    db.add_all(models.Operator(**o.model_dump()) for o in OPERATORS)
    db.add(models.ShopCalendar(id=1, **CALENDAR.model_dump()))
    db.add(models.AppFlag(key="sample_shop", value="yes"))  # the UI labels it as made up
    db.commit()
    return True


if __name__ == "__main__":
    with SessionLocal() as db:
        print(
            "Sample shop added." if seed(db) else "Database already has shop data; nothing added."
        )
