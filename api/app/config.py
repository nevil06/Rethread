"""Runtime configuration read from environment variables (see .env.example)."""
import os
from dataclasses import dataclass, field


def _bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    database_url: str = field(default_factory=lambda: os.environ["DATABASE_URL"])
    jwt_secret: str = field(default_factory=lambda: os.environ["JWT_SECRET"])
    jwt_algorithm: str = "HS256"
    jwt_ttl_hours: int = 12
    demo_mode: bool = field(default_factory=lambda: _bool(os.getenv("DEMO_MODE"), True))
    upload_dir: str = field(default_factory=lambda: os.getenv("UPLOAD_DIR", "/data/uploads"))
    sql_dir: str = field(default_factory=lambda: os.getenv("SQL_DIR", "/db/init"))
    cors_origins: list[str] = field(
        default_factory=lambda: [
            o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()
        ]
    )
    max_upload_bytes: int = 5 * 1024 * 1024
    reservation_hours: int = 48
    # Razorpay test-mode keys. Without both, the shop falls back to the simulated payment.
    razorpay_key_id: str = field(default_factory=lambda: os.getenv("RAZORPAY_KEY_ID", "").strip())
    razorpay_key_secret: str = field(default_factory=lambda: os.getenv("RAZORPAY_KEY_SECRET", "").strip())

    @property
    def razorpay_enabled(self) -> bool:
        return bool(self.razorpay_key_id and self.razorpay_key_secret)


settings = Settings()

if len(settings.jwt_secret) < 16:
    raise RuntimeError("JWT_SECRET must be at least 16 characters long")
