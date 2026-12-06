"""Capture the release and transition gates on an isolated copy of the workspace."""

import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def record(name, passed, evidence):
    return {"name": name, "passed": passed, "evidence": evidence}


def command(args, cwd):
    result = subprocess.run(args, cwd=cwd, capture_output=True, text=True)
    return {
        "command": args,
        "exit_code": result.returncode,
        "output_tail": (result.stdout + result.stderr).strip()[-1800:],
    }


def snapshot(destination):
    listing = subprocess.check_output(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"],
        cwd=ROOT,
    )
    for name in set(listing.decode().split("\0")) - {""}:
        source = ROOT / name
        if not source.is_file() and not source.is_symlink():
            continue
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target, follow_symlinks=False)


def main():
    steps = []
    stage = "env_check"
    try:
        with tempfile.TemporaryDirectory(prefix="life-guide-harness-") as directory:
            workspace = Path(directory)
            node = command(["node", "--version"], ROOT)
            npm = command(["npm", "--version"], ROOT)
            correct_node = node["output_tail"].startswith("v22.")
            steps.append(record(stage, correct_node and npm["exit_code"] == 0, {"node": node, "npm": npm}))
            if not steps[-1]["passed"]:
                return steps

            stage = "seed_data"
            snapshot(workspace)
            lock_hash = hashlib.sha256((workspace / "package-lock.json").read_bytes()).hexdigest()
            install = command(["npm", "ci"], workspace)
            steps.append(record(stage, install["exit_code"] == 0, {"lock_sha256": lock_hash, "install": install}))
            if not steps[-1]["passed"]:
                return steps

            stage = "run_scenario"
            checks = []
            for name in ("lint", "build", "audit:paths"):
                result = command(["npm", "run", name], workspace)
                checks.append(result)
                if result["exit_code"]:
                    steps.append(record(stage, False, {"checks": checks}))
                    return steps
            scenario = command(["node", "--import", "tsx", "--test", "tests/transitions.test.ts"], workspace)
            checks.append(scenario)
            steps.append(record(stage, scenario["exit_code"] == 0, {"checks": checks}))
            if not steps[-1]["passed"]:
                return steps

            stage = "query_evidence"
            health = command(["bash", "scripts/smoke-production.sh"], workspace)
            steps.append(record(stage, health["exit_code"] == 0, {"production_health": health}))
            stage = "clean_environment"
        steps.append(record(stage, not workspace.exists(), {"temporary_workspace_removed": not workspace.exists()}))
    except (OSError, subprocess.SubprocessError) as error:
        steps.append(record(stage, False, {"error": str(error)}))
    return steps


if __name__ == "__main__":
    evidence = main()
    print(json.dumps({
        "target_system": "人生无限指南 V2 行政样本",
        "database_type": "Versioned path catalog",
        "overall_passed": len(evidence) == 5 and all(step["passed"] for step in evidence),
        "steps": evidence,
    }, ensure_ascii=False))
