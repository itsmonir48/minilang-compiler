import subprocess
import sys

from minilang import __version__
from minilang.cli import main


def test_main_without_command_prints_help(capsys):
    assert main([]) == 0
    assert "usage: minilang" in capsys.readouterr().out


def test_python_dash_m_version():
    result = subprocess.run(
        [sys.executable, "-m", "minilang", "--version"],
        capture_output=True,
        text=True,
        check=True,
    )
    assert result.stdout.strip() == f"minilang {__version__}"


def test_inputs_starting_with_minus(capsys):
    """'-(2+3)*4' is an input, not an option."""
    from minilang.cli import main

    assert main(["translate", "-(2+3)*+4"]) == 0
    assert "postfix        : 2 3 + ~ 4 *" in capsys.readouterr().out
    assert main(["translate", "~ 5", "--from", "prefix"]) == 0
    assert main(["parsetree", "-a"]) == 1                     # unary minus: clear error
    assert "unary minus" in capsys.readouterr().err
