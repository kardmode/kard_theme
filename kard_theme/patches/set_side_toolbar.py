import frappe

APP = "erpnext"  # the desk shows this app's buttons on every page (see kard_desk16.js)

# (what it opens, its name, hidden)
BUTTONS = [
	("Sidebar", "Accounts", 0),
	("Sidebar", "Selling", 0),
	("Sidebar", "Buying", 0),
	("Sidebar", "Stock", 0),
	("Sidebar", "Manufacturing", 0),
	("Sidebar", "Projects", 0),
	("Workspace", "HR", 0),
	("Sidebar", "Assets", 0),
	("Sidebar", "Quality", 1),
	("Sidebar", "MRP", 1),
	("Sidebar", "Setup", 1),
	("Sidebar", "CRM", 1),
	("Sidebar", "Support", 1),
]
# buttons ERPNext's own list does not have need an icon and a title
ADDED = {("Workspace", "HR"): {"icon": "user-round-group", "title": "HR", "added": 1}}


def execute():
	"""Start v16 with our side toolbar, as saved by Manage Dock > For everyone.

	Runs once, and leaves a site that already has a list alone: from then on Manage Dock decides.
	"""
	if APP not in frappe.get_installed_apps() or not frappe.db.exists("DocType", "Dock"):
		return
	if any(not d.user for d in frappe.get_all("Dock", {"app": APP, "standard": 0}, ["user"])):
		return

	# saved as it is, not through save_site_dock: that refuses the whole list when a button it
	# names is not on the site yet, and one missing button must not stop a migrate
	doc = frappe.new_doc("Dock")
	doc.app = APP
	for link_type, link_to, hidden in BUTTONS:
		row = {"link_type": link_type, "link_to": link_to, "hidden": hidden}
		doc.append("items", {**row, **ADDED.get((link_type, link_to), {})})
	doc.insert(ignore_permissions=True)
