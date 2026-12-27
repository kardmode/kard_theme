// Fits the theme to Frappe v16's desk, which has no navbar: a rail (dock), one side menu per module, and the
// user menu at the bottom left. Loaded before the other theme files.
//  - /desk opens a workspace instead of the Apps screen (Kard Theme Settings > Home Workspace)
//  - Frappe's rail replaces the mini sidebar
//  - Start takes the logo's place at the top of the rail, with Home under it; Ctrl+K opens Start, which has the
//    search box, so the rail's own Search button goes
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
	// other ways there: the Back button, or a page that sends you to an empty address when it is done
	if (frappe.router && frappe.router.route && !frappe.router.__kard_home) {
		frappe.router.__kard_home = true;
		const route = frappe.router.route;
		frappe.router.route = function () {
			if (DESK_ROOT.test(window.location.pathname) && home_url()) {
				window.history.replaceState(null, "", home_url());
			}
			return route.apply(this, arguments);
		};
	}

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

	// the same name bubble as the rail's other buttons
	const name_tile = (el, text) =>
		new frappe.ui.Tooltip(el, { text, side: "right", delay: 0, offset: 10, class: "es-tooltip--plain" });

	function add_start_button() {
		if (!start_on()) return;
		const label = __("Start");
		const icon = '<svg class="icon icon-sm" aria-hidden="true"><use href="#icon-grid"></use></svg>';
		const top = document.querySelector("#desk-dock .dock-logo");
		const dock = document.querySelector("#desk-dock .dock-utilities");
		if (top && dock && !top.querySelector(".kard-start-dock")) {
			const btn = $(
				`<button type="button" class="dock-item kard-start-dock" aria-label="${label}">
					<span class="dock-item-icon">${icon}</span>
				</button>`
			);
			btn.on("click", () => start().toggle());
			btn.appendTo(top);
			name_tile(btn[0], label);

			// the logo was the way home; go_home above picks the page
			const home = $(
				`<a class="dock-item kard-home-dock" href="/desk" aria-label="${__("Home")}">
					<span class="dock-item-icon"><svg class="icon icon-sm" aria-hidden="true"><use href="#icon-home"></use></svg></span>
				</a>`
			);
			home.prependTo(dock);
			name_tile(home[0], __("Home"));

			// the profile button stood at the foot of the rail, far away on a tall screen; now it ends the top group
			const user = document.querySelector("#desk-dock > .dock-user");
			if (user) dock.append(user);
		}
		document.body.classList.toggle("kard-start-searches", takes_search());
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

	// One rail on every page. Frappe changes its buttons with the app the page is in, and an app without a list of
	// buttons (Fleet, Biometric Integration) gets no rail at all, which took Start, Home and the profile button away.
	const rail_proto = frappe.ui.Sidebar && frappe.ui.Sidebar.prototype;
	if (rail_proto && rail_proto.get_sidebar_app && !rail_proto.__kard_one_rail) {
		rail_proto.__kard_one_rail = true;
		const own_app = rail_proto.get_sidebar_app;
		rail_proto.get_sidebar_app = function () {
			const app = own_app.call(this);
			if (!start_on()) return app;
			const apps = frappe.boot.app_data || [];
			const has_rail = (a) => !!a && this.collect_dock_entries(a).length > 0;
			return [apps.find((a) => a.app_name === "erpnext"), app, ...apps].find(has_rail) || app;
		};
		// someone who may open none of the modules still gets the buttons above the line
		const enabled = rail_proto.dock_enabled;
		rail_proto.dock_enabled = function () {
			return start_on() || enabled.call(this);
		};
	}

	// a module button that only opens the home page repeats Home (ERPNext's Setup, whose first page is Home)
	const dock_proto = frappe.ui.Dock && frappe.ui.Dock.prototype;
	// its menu opens downwards from there, not up from the foot
	if (dock_proto && dock_proto.setup_user_menu && !dock_proto.__kard_user_menu) {
		dock_proto.__kard_user_menu = true;
		const setup = dock_proto.setup_user_menu;
		dock_proto.setup_user_menu = function () {
			if (!start_on()) return setup.call(this);
			const sidebar = this.sidebar;
			this.sidebar = { create_user_menu: (opts) => sidebar.create_user_menu({ ...opts, align: "start" }) };
			try {
				return setup.call(this);
			} finally {
				this.sidebar = sidebar;
			}
		};
	}
	if (dock_proto && dock_proto.make_dock_item && !dock_proto.__kard_no_repeat) {
		dock_proto.__kard_no_repeat = true;
		const make = dock_proto.make_dock_item;
		dock_proto.make_dock_item = function (entry) {
			const opens = entry && this.sidebar.dock_entry_route(entry);
			const home = start_on() && home_workspace();
			if (opens && home && opens.split("/").pop() === frappe.router.slug(home)) return null;
			return make.apply(this, arguments);
		};
	}

	// ------------------------------------------------------------------ user menu

	// With developer mode on, Manage Dock saves into the app's own files, which the app's next update replaces.
	// Here it saves for this site ("For everyone") or for the user only.
	function manage_rail() {
		return frappe.require("arrangement_editor.bundle.js").then(() => {
			class RailManager extends frappe.ui.DockManager {
				get layers() {
					const { app, ...rest } = super.layers;
					return rest;
				}
				prepare() {
					super.prepare();
					this.can_export = false;
				}
			}
			new RailManager();
		});
	}

	const proto = frappe.ui.Sidebar && frappe.ui.Sidebar.prototype;
	if (proto && proto.user_menu_options && !proto.__kard_user_menu) {
		proto.__kard_user_menu = true;
		const original = proto.user_menu_options;
		proto.user_menu_options = function () {
			const groups = original.call(this);
			const manage = ((groups && groups[0] && groups[0].options) || []).find((o) => o.name === "workspace-selector");
			if (manage) manage.onclick = manage_rail;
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
