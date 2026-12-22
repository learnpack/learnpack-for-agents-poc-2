import pytest

@pytest.mark.it('prints hello')
def test_hello(capsys, app):
    app()
    assert capsys.readouterr().out == 'hello\n'
