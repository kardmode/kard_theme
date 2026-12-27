"""
Workspace edits that app updates cannot wipe.

Frappe v16 can keep a site's edits of an app's page (Buying, Stock, Home ...) in a record of its own, Custom
Workspace, which updates never touch. It does so only with developer mode off; with it on, edits go into the
app's page, and the next update that ships a newer page replaces them. This site needs developer mode for its
DocTypes, so the page editor is told it is off, for the length of its own requests only.

The rest carries the pages edited on v15 over to v16:
  - save_before_upgrade  (patch, before v16 replaces the pages) writes them to a file in the site's private folder
  - restore_after_upgrade  (after_migrate, once) puts them in Custom Workspace, or, for a page v16 no longer
                         ships (HR), makes it the site's own page
"""

import functools
import json
import os

import frappe
from frappe.desk.doctype.custom_workspace import custom_workspace
from frappe.desk.doctype.workspace import workspace as core

# ------------------------------------------------------------------ editing


def in_site_storage(fn):
	"""Run one of the page editor's methods as it runs with developer mode off."""

	@functools.wraps(fn)
	def wrapper(*args, **kwargs):
		conf = frappe.local.conf
		# a copy: the original may be shared with other requests
		frappe.local.conf = frappe._dict(conf, developer_mode=0)
		try:
			return fn(*args, **kwargs)
		finally:
			frappe.local.conf = conf

	return wrapper


save_page = frappe.whitelist()(in_site_storage(core.save_page))
update_page = frappe.whitelist()(in_site_storage(core.update_page))
get_workspace_settings = frappe.whitelist()(in_site_storage(core.get_workspace_settings))
update_workspace_settings = frappe.whitelist()(in_site_storage(core.update_workspace_settings))
set_workspace_module = frappe.whitelist()(in_site_storage(core.set_workspace_module))
delete_page = frappe.whitelist()(in_site_storage(core.delete_page))


def apply_patches():
	"""
	The site's version of a block wins over the app's block of the same name. Frappe adds the site's after
	the app's and the page draws the first, so editing one of the app's own shortcuts changed nothing.
	"""
	if getattr(custom_workspace, "_kard_site_blocks_win", False):
		return
	custom_workspace._kard_site_blocks_win = True
	append = custom_workspace._append_widgets

	def _append_widgets(doc, widgets):
		for kind, items in widgets.items():
			field = custom_workspace.WIDGET_PARENTFIELD.get(kind)
			if field and field != "links":  # cards of the same name are replaced by Frappe itself
				ours = {item.get("label") for item in items}
				doc.set(field, [row for row in doc.get(field) if row.label not in ours])
		return append(doc, widgets)

	custom_workspace._append_widgets = _append_widgets


# ------------------------------------------------------------------ v15 to v16

CHILD_TABLES = {
	"links": "Workspace Link",
	"shortcuts": "Workspace Shortcut",
	"charts": "Workspace Chart",
	"number_cards": "Workspace Number Card",
	"quick_lists": "Workspace Quick List",
	"custom_blocks": "Workspace Custom Block",
}
# pages in our own apps: they change only when we change them
OWN_MODULES = ("MRP", "Kard Theme", "Fleet", "Biometric Integration")
# modules that have no menu on v16 -> the one their page is listed in instead
MOVED_MODULES = {"HR": "HR Setup"}
# older history rows come from the import into this system, not from edits
EDITED_SINCE = "2025-01-01"
BOOKKEEPING = {
	"name", "owner", "creation", "modified", "modified_by", "docstatus", "idx",
	"parent", "parentfield", "parenttype", "doctype",
}


def saved_pages_path():
	return frappe.get_site_path("private", "kard_workspaces_v15.json")


def save_before_upgrade():
	"""Patch, before v16 brings its own pages. On a site that is on v16 already there is nothing to save."""
	if frappe.db.table_exists("Custom Workspace"):
		return
	pages = frappe.db.sql(
		"""select * from `tabWorkspace` w where public = 1 and ifnull(module, '') not in %(own)s
		and exists (select name from `tabVersion` where ref_doctype = 'Workspace' and docname = w.name
			and creation >= %(since)s)""",
		{"own": OWN_MODULES, "since": EDITED_SINCE},
		as_dict=True,
	)
	for page in pages:
		for field, table in CHILD_TABLES.items():
			page[field] = frappe.db.sql(
				f"select * from `tab{table}` where parent = %s and parentfield = %s order by idx",
				(page.name, field),
				as_dict=True,
			)
	with open(saved_pages_path(), "w") as f:
		json.dump(pages, f, default=str, indent=1)
	if pages:
		# v15 marks these as the newest before an update; as the oldest, v16 puts its own page underneath
		frappe.db.sql(
			"update `tabWorkspace` set modified = '2000-01-01' where name in %s", (tuple(p.name for p in pages),)
		)


# the name of the patch that did this before; sites that ran it are done
RESTORED = "kard_theme.patches.restore_workspace_edits"


def restore_after_upgrade():
	"""
	after_migrate, once. Not a patch: HRMS's patches run after ours and delete the HR page, and what v16 no
	longer has (Blog, Newsletter) is removed after all patches, so its links would still look alive.
	"""
	if not os.path.exists(saved_pages_path()) or frappe.db.exists("Patch Log", {"patch": RESTORED}):
		return
	from frappe.modules.patch_handler import update_patch_log

	restore()
	update_patch_log(RESTORED)


def restore():
	"""Returns {page: names of the blocks left out}."""
	if not os.path.exists(saved_pages_path()):
		return {}
	with open(saved_pages_path()) as f:
		pages = [frappe._dict(page) for page in json.load(f)]

	from frappe.model.sync import create_entity_file_map

	shipped = create_entity_file_map(["Workspace"])["Workspace"]
	report = {}
	for page in pages:
		content, widgets, left_out = collect_blocks(page)
		if page.name in shipped:
			restore_as_edit(page, content, widgets)
		else:
			restore_as_own_page(page, content, widgets)
		if left_out:
			report[page.name] = left_out
			print(f"Workspace {page.name}: left out, no longer in this version: {', '.join(left_out)}")
	return report


def restore_as_edit(page, content, widgets):
	if frappe.db.exists("Custom Workspace", page.name):
		return  # edited on v16 already
	frappe.get_doc(
		{
			"doctype": "Custom Workspace",
			"workspace": page.name,
			"content": json.dumps(content),
			"widgets": json.dumps(widgets),
			"override_sequence": 1,
			"sequence_id": page.sequence_id,
		}
	).insert(ignore_permissions=True)


def restore_as_own_page(page, content, widgets):
	if frappe.db.exists("Workspace", page.name):
		# not the app's any more, or the clean-up at the end of the update deletes it
		frappe.db.set_value("Workspace", page.name, "standard", 0, update_modified=False)
		frappe.clear_document_cache("Workspace", page.name)
		return
	module = MOVED_MODULES.get(page.module, page.module)
	doc = frappe.new_doc("Workspace")
	doc.update(
		{
			"title": page.title,
			"label": page.label,
			"public": 1,
			"standard": 0,
			"type": "Workspace",
			"module": module if frappe.db.exists("Module Def", module) else core.CUSTOM_MODULE,
			"icon": page.icon,
			"indicator_color": page.indicator_color,
			"sequence_id": page.sequence_id,
			"content": json.dumps(content),
		}
	)
	custom_workspace._append_widgets(doc, widgets)
	doc.insert(ignore_permissions=True)
	core.add_to_sidebar(doc)


def collect_blocks(page):
	"""The page's layout with the rows its blocks point at, minus what this version no longer has."""
	content, widgets, left_out = [], {}, []
	for block in json.loads(page.content or "[]"):
		kind = block.get("type")
		if kind not in custom_workspace.WIDGET_PARENTFIELD:
			content.append(block)
			continue
		label = (block.get("data") or {}).get(f"{kind}_name")
		if kind == "card":
			widget, gone = collect_card(page.links, label)
			left_out += [f"{label} > {name}" for name in gone]
		else:
			rows = page.get(custom_workspace.WIDGET_PARENTFIELD[kind]) or []
			row = next((r for r in rows if r.get("label") == label), None)
			widget = {k: v for k, v in row.items() if k not in BOOKKEEPING} if row else None
			if widget and not target_exists(widget, kind):
				widget = None
			if widget and kind == "shortcut":
				widget["stats_filter"] = as_filter_list(widget)
		if not widget:
			left_out.append(label)
			continue
		content.append(block)
		widgets.setdefault(kind, []).append(widget)
	return content, widgets, left_out


def collect_card(rows, label):
	"""A card is a "Card Break" row and the links after it, up to the next one."""
	card, links, gone = None, [], []
	for row in rows:
		if row.get("type") == "Card Break":
			if card:
				break
			if row.get("label") == label:
				card = {k: row.get(k) for k in ("label", "icon", "description", "hidden")}
		elif card:
			if frappe.db.exists(row.get("link_type"), row.get("link_to")):
				links.append({k: v for k, v in row.items() if k not in BOOKKEEPING})
			else:
				gone.append(row.get("label"))
	if not links:
		return None, gone
	return {**card, "links": json.dumps(links), "link_count": len(links)}, gone


def as_filter_list(shortcut):
	"""
	{"status": "Open"} -> [[doctype, "status", "=", "Open", false]]. The shortcut's edit box misreads the
	short form and saves a broken filter. Filters with code in them (frappe.session.user) stay as they are.
	"""
	stored = shortcut.get("stats_filter")
	try:
		filters = json.loads(stored)
	except (TypeError, ValueError):
		return stored
	if not isinstance(filters, dict) or shortcut.get("type") != "DocType":
		return stored
	rows = []
	for field, value in filters.items():
		operator, value = value if isinstance(value, list) else ("=", value)
		rows.append([shortcut["link_to"], field, operator, value, False])
	return json.dumps(rows)


def target_exists(widget, kind):
	if kind == "shortcut":
		return widget.get("type") == "URL" or bool(frappe.db.exists(widget.get("type"), widget.get("link_to")))
	doctype, field = {
		"chart": ("Dashboard Chart", "chart_name"),
		"number_card": ("Number Card", "number_card_name"),
		"quick_list": ("DocType", "document_type"),
		"custom_block": ("Custom HTML Block", "custom_block_name"),
	}[kind]
	return bool(frappe.db.exists(doctype, widget.get(field)))
