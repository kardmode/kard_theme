"""Put the workspace pages edited on v15 back, where updates cannot replace them."""

from kard_theme.workspace_edits import restore


def execute():
	restore()
