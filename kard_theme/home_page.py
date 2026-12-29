"""
The home page is open to everyone its roles allow, also to users who have its module blocked.

Frappe v16 hides every page of a blocked module. Home belongs to Setup, so blocking Setup on a user took their
home page away and the Home button led to the Apps screen. The rest of the module stays hidden.
"""

import frappe
from frappe.core.doctype.custom_role.custom_role import get_custom_allowed_roles
from frappe.desk import desktop


def home_page():
	"""The page kard_desk16.js opens for a user without a Default Workspace."""
	return frappe.db.get_single_value("Kard Theme Settings", "home_workspace", cache=True) or "Home"


def apply_patches():
	if getattr(desktop.Workspace, "_kard_home_open", False):
		return
	desktop.Workspace._kard_home_open = True
	original = desktop.Workspace.is_permitted

	def is_permitted(self):
		if original(self):
			return True
		if not self.doc.public or self.doc.name != home_page():
			return False
		allowed = {d.role for d in self.doc.roles} | set(get_custom_allowed_roles("page", self.doc.name))
		return not allowed or bool(allowed & set(frappe.get_roles()))

	desktop.Workspace.is_permitted = is_permitted
