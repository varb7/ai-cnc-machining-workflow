from sqlalchemy import JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class Machine(Base):
    __tablename__ = "machines"
    id: Mapped[str] = mapped_column(String(20), primary_key=True)  # shop's own code, e.g. "L-2"
    name: Mapped[str]
    type: Mapped[str]  # lathe | vmc | hmc
    # nested specs stored as JSON, same shape as the machine record in PLANNING.md
    controller: Mapped[dict] = mapped_column(JSON)
    envelope: Mapped[dict] = mapped_column(JSON)
    spindle: Mapped[dict] = mapped_column(JSON)
    tooling: Mapped[dict] = mapped_column(JSON)  # turret (lathe) or magazine (mill)
    options: Mapped[list] = mapped_column(JSON)
    active: Mapped[bool] = mapped_column(default=True)


class Operator(Base):
    __tablename__ = "operators"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    shift: Mapped[int]
    setup_types: Mapped[list] = mapped_column(JSON)  # machine types they can set up
    active: Mapped[bool] = mapped_column(default=True)


class AppFlag(Base):
    """Small key/value markers, e.g. 'sample_shop' while the made-up sample data is loaded."""

    __tablename__ = "app_flags"
    key: Mapped[str] = mapped_column(String(50), primary_key=True)
    value: Mapped[str]


class ShopCalendar(Base):
    """One row (id 1): the whole shop works one calendar."""

    __tablename__ = "shop_calendar"
    id: Mapped[int] = mapped_column(primary_key=True)
    shifts_per_day: Mapped[int]
    first_shift_start: Mapped[str]  # "HH:MM"
    hours_per_shift: Mapped[float]
    efficiency_pct: Mapped[int]
    working_days: Mapped[list] = mapped_column(JSON)  # ["mon", ...]
    machines_per_operator: Mapped[int]
