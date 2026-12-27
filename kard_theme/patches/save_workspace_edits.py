"""Keep the workspace pages edited on v15, before v16 brings its own."""

from kard_theme.workspace_edits import save_before_upgrade


def execute():
	save_before_upgrade()
