# -*- coding: utf-8 -*-
from __future__ import unicode_literals
from . import __version__ as app_version

app_name = "kard_theme"
app_title = "Kard Theme"
app_publisher = "kardmode"
app_description = "Custom Frappe Theme"
app_icon = "octicon octicon-file-directory"
app_color = "grey"
app_email = "kardmode@gmail.com"
app_license = "MIT"

# Includes in <head>
# ------------------

# include js, css files in header of desk.html
app_include_css = [
	"/assets/kard_theme/css/kard_theme.css",
	"/assets/kard_theme/css/kard_start.css",
]
app_include_js = [
	"/assets/kard_theme/js/kard_desk16.js",
	"/assets/kard_theme/js/kard_layout16.js",
	"/assets/kard_theme/js/kard_theme.js",
	"/assets/kard_theme/js/folder_widget.js",
	"/assets/kard_theme/js/kard_start.js",
	"/assets/kard_theme/js/kard_start_panel.js",
]

boot_session = "kard_theme.kard_theme.utils.boot_session"
extend_bootinfo = ["kard_theme.api.extend_bootinfo"]
after_migrate = ["kard_theme.workspace_edits.restore_after_upgrade", "kard_theme.api.clear_app_index"]
# include js, css files in header of web template
# web_include_css = "/assets/kard_theme/css/kard_theme.css"
# web_include_js = "/assets/kard_theme/js/kard_theme.js"

# include js in page
# page_js = {"workspaces" : "public/js/workspace.js"}

# include js in doctype views
# doctype_js = {"dashboard" : "public/js/dashboard.js"}
# doctype_js = {"doctype" : "public/js/doctype.js"}
# doctype_list_js = {"doctype" : "public/js/doctype_list.js"}
# doctype_tree_js = {"doctype" : "public/js/doctype_tree.js"}
# doctype_calendar_js = {"doctype" : "public/js/doctype_calendar.js"}

# Home Pages
# ----------

# application home page (will override Website Settings)
# home_page = "login"

# website user home page (by Role)
# role_home_page = {
#	"Role": "home_page"
# }

# Website user home page (by function)
# get_website_user_home_page = "kard_theme.utils.get_home_page"

# Generators
# ----------

# automatically create page for each record of this doctype
# website_generators = ["Web Page"]

# Installation
# ------------

# before_install = "kard_theme.install.before_install"
# after_install = "kard_theme.install.after_install"

# Desk Notifications
# ------------------
# See frappe.core.notifications.get_notification_config

# notification_config = "kard_theme.notifications.get_notification_config"

# Permissions
# -----------
# Permissions evaluated in scripted ways

# permission_query_conditions = {
# 	"Event": "frappe.desk.doctype.event.event.get_permission_query_conditions",
# }
#
# has_permission = {
# 	"Event": "frappe.desk.doctype.event.event.has_permission",
# }

# Document Events
# ---------------
# Hook on document methods and events

_clear_app_index = {
	"on_update": "kard_theme.api.clear_app_index",
	"on_trash": "kard_theme.api.clear_app_index",
	"after_rename": "kard_theme.api.clear_app_index",
}
doc_events = {
	"DocType": _clear_app_index,
	"Report": _clear_app_index,
	"Page": _clear_app_index,
}

# doc_events = {
# 	"*": {
# 		"on_update": "method",
# 		"on_cancel": "method",
# 		"on_trash": "method"
#	}
# }

# Scheduled Tasks
# ---------------

# scheduler_events = {
# 	"all": [
# 		"kard_theme.tasks.all"
# 	],
# 	"daily": [
# 		"kard_theme.tasks.daily"
# 	],
# 	"hourly": [
# 		"kard_theme.tasks.hourly"
# 	],
# 	"weekly": [
# 		"kard_theme.tasks.weekly"
# 	]
# 	"monthly": [
# 		"kard_theme.tasks.monthly"
# 	]
# }

# Testing
# -------

# before_tests = "kard_theme.install.before_tests"

# Overriding Whitelisted Methods
# ------------------------------
#
# Edits of an app's workspace page are kept apart from it, so updates cannot replace them (workspace_edits.py)
# and the home page stays open to users who have its module blocked (home_page.py)
before_request = ["kard_theme.workspace_edits.apply_patches", "kard_theme.home_page.apply_patches"]

override_whitelisted_methods = {
	"frappe.desk.doctype.workspace.workspace.save_page": "kard_theme.workspace_edits.save_page",
	"frappe.desk.doctype.workspace.workspace.update_page": "kard_theme.workspace_edits.update_page",
	"frappe.desk.doctype.workspace.workspace.get_workspace_settings": "kard_theme.workspace_edits.get_workspace_settings",
	"frappe.desk.doctype.workspace.workspace.update_workspace_settings": "kard_theme.workspace_edits.update_workspace_settings",
	"frappe.desk.doctype.workspace.workspace.set_workspace_module": "kard_theme.workspace_edits.set_workspace_module",
	"frappe.desk.doctype.workspace.workspace.delete_page": "kard_theme.workspace_edits.delete_page",
	# "frappe.desk.moduleview.get": "kard_theme.kard_theme.doctype.kard_theme_settings.kard_theme_settings.get",
	# "frappe.desk.moduleview.get_desktop_settings": "kard_theme.kard_theme.doctype.kard_theme_settings.kard_theme_settings.get_desktop_settings",
}

fixtures = [
	 {"doctype": "Custom Field",
	  "filters": [
		[
            "module", "in", [
                "Kard Theme",
            ]
        ]
    ]},
]

		

