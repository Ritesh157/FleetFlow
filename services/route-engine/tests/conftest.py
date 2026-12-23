import pytest

from app import fallback


@pytest.fixture(autouse=True)
def _reset_last_known_good() -> None:
    """The fallback store is process-global; isolate every test from it."""
    fallback.store.clear()
