// Fits the theme to Frappe v16's desk, which has no navbar: a rail (dock), one side menu per module, and the
// user menu at the bottom left. Loaded before the other theme files.
//  - /desk opens a workspace instead of the Apps screen (Kard Theme Settings > Home Workspace)
//  - Frappe's rail replaces the mini sidebar
//  - Start button on the rail; the search button and Ctrl+K open the Start menu
//  - tabbed forms switch in the user menu
(function () {
	const settings = (frappe.boot && frappe.boot.kard_settings) || {};
	if (!cint(settings.enable_theme) || !frappe.session || frappe.session.user === "Guest") return;

	settings.enable_new_global_sidebar = 0; // the rail does this job now

	// Side menus of the site's own modules (Custom Workspaces) belong to no app, and so get no rail: use ERPNext's.
	const menus = frappe.boot.module_sidebars || {};
	const has_erpnext = (frappe.boot.app_data || []).some((a) => a.app_name === "erpnext");
	if (has_erpnext) Object.values(menus).forEach((menu) => menu && !menu.app && (menu.app = "erpnext"));

	// ------------------------------------------------------------------ home

	const DESK_ROOT = /^\/(desk|app)\/?$/;

	function home_workspace() {
		const pages = (frappe.boot.workspaces && frappe.boot.workspaces.pages) || [];
		const own = frappe.boot.user && frappe.boot.user.default_workspace;
		const wanted = [own && own.name, settings.home_workspace, "Home"].filter(Boolean);
		const name = wanted.find((w) => pages.some((p) => p.name === w && cint(p.public)));
		return cint(settings.show_apps_screen) ? null : name || null;
	}

	function home_url() {
		const name = home_workspace();
		return name ? "/desk/" + frappe.router.slug(name) : null;
	}

	// first load: change the address before the router reads it, so the Apps screen never flashes by
	if (DESK_ROOT.test(window.location.pathname) && home_url()) {
		window.history.replaceState(null, "", home_url());
	}

	function go_home(e) {
		const link = e.target.closest && e.target.closest('a[href="/desk"], a[href="/app"]');
		if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.button || !home_url()) return;
		e.preventDefault();
		e.stopImmediatePropagation();
		frappe.set_route(home_url());
	}
	document.addEventListener("click", go_home, true);

	// ------------------------------------------------------------------ Start menu

	const start = () => frappe.kard_start;
	const start_on = () => !!(start() && start().is_enabled && start().is_enabled());
	const takes_search = () => {
		const v = (frappe.boot.kard_start || {}).replace_awesomebar;
		return start_on() && (v === undefined || v === null || !!cint(v));
	};

	document.addEventListener(
		"click",
		(e) => {
			if (!takes_search() || !(e.target.closest && e.target.closest(".navbar-modal-search-mobile"))) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			start().open();
		},
		true
	);
	document.addEventListener(
		"keydown",
		(e) => {
			if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || (e.key || "").toLowerCase() !== "k") return;
			if (!takes_search()) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			start().toggle();
		},
		true
	);

	function add_start_button() {
		if (!start_on()) return;
		const label = __("Start");
		const icon = '<svg class="icon icon-sm" aria-hidden="true"><use href="#icon-grid"></use></svg>';
		const dock = document.querySelector("#desk-dock .dock-utilities");
		if (dock && !dock.querySelector(".kard-start-dock")) {
			const btn = $(
				`<button class="dock-item kard-start-dock" aria-label="${label}" title="${label}">
					<span class="dock-item-icon">${icon}</span>
				</button>`
			);
			btn.on("click", () => start().toggle());
			btn.prependTo(dock);
		}
		// a module without a rail shows the same buttons as rows of its side menu
		const band = document.querySelector(".body-sidebar .standard-items-band");
		if (band && !band.querySelector(".kard-start-row")) {
			const row = $(
				`<div class="kard-start-row"><div class="standard-sidebar-item">
					<a class="item-anchor" role="button" tabindex="0">
						<span class="sidebar-item-icon">${icon}</span>
						<span class="sidebar-item-label">${label}</span>
					</a>
				</div></div>`
			);
			row.on("click", () => start().toggle());
			row.prependTo(band);
		}
	}
	$(document).on("app_ready page-change", () => setTimeout(add_start_button, 0));

	// ------------------------------------------------------------------ user menu

	const proto = frappe.ui.Sidebar && frappe.ui.Sidebar.prototype;
	if (proto && proto.user_menu_options && !proto.__kard_user_menu) {
		proto.__kard_user_menu = true;
		const original = proto.user_menu_options;
		proto.user_menu_options = function () {
			const groups = original.call(this);
			const on = !!(frappe.boot.ui_preferences && frappe.boot.ui_preferences.tabbed_forms);
			if (groups && groups[0] && groups[0].options) {
				groups[0].options.push({
					name: "tabbed-forms",
					label: on ? __("Disable Tabbed Forms") : __("Enable Tabbed Forms"),
					icon: "layout-list",
					onclick: () =>
						frappe
							.call("kard_theme.api.set_tabbed_forms", { enabled: on ? 0 : 1 })
							.then(() => window.location.reload()),
				});
			}
			return groups;
		};
	}
})();
