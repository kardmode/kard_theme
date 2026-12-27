"""
Workspace edits that app updates cannot wipe.

An update replaces an app's page (Buying, Stock, HR ...) when the app's file is newer than the page on the
site, edited or not. So just before an update, the pages edited here are marked as the newest.
On v16 the edits are kept apart from the app's page instead: see this file on the version-16 branch.
"""

import frappe

# pages in our own apps: they change only when we change them
OWN_MODULES = ("MRP", "Kard Theme", "Fleet", "Biometric Integration")
# older history rows come from the import into this system, not from edits
EDITED_SINCE = "2025-01-01"


def keep_edited_pages():
	"""before_migrate"""
	frappe.db.sql(
		"""update `tabWorkspace` w set modified = %(now)s
		where public = 1 and ifnull(module, '') not in %(own)s
		and exists (select name from `tabVersion` where ref_doctype = 'Workspace' and docname = w.name
			and creation >= %(since)s)""",
		{"now": frappe.utils.now(), "own": OWN_MODULES, "since": EDITED_SINCE},
	)
