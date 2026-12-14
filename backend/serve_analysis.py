"""Start the standalone API with the same configuration as start-backend.cmd."""
import os
import sys
from runtime_config import ANALYSIS_ROOT, analysis_environment, analysis_settings, load_environment

if __name__ == "__main__":
    load_environment()
    options = analysis_settings()
    os.chdir(ANALYSIS_ROOT)
    os.execve(sys.executable, [sys.executable, "-m", "uvicorn", "ai.api.app:app",
              "--host", "127.0.0.1", "--port", "8000", "--workers", "1", "--no-access-log"],
              analysis_environment(options))
