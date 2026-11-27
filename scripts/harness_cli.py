"""Run the shared Coding Harness with this repository as the project root."""

import os
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
default_cli = root.parent.parent / "ai_coding_harness" / "scripts" / "harness_cli.py"
cli = Path(os.environ.get("HARNESS_CLI", str(default_cli))).expanduser().resolve()
if not cli.is_file() or cli == Path(__file__).resolve():
    sys.exit("找不到 Coding Harness CLI。请通过 HARNESS_CLI 指定共享 CLI 的路径。")

os.chdir(root)
os.execv(sys.executable, [sys.executable, str(cli), *sys.argv[1:]])
