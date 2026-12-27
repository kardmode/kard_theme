// Frappe v16 layout, closer to what we had on v15:
//  - the module menu is an overlay: a button on the icon rail opens it, picking something closes it
//  - Help is in the user menu
//  - phones: Start in the tab bar, and a Start button on forms, which have no tab bar; Notifications and
//    Profile open over the page instead of leaving it
//  - form header: click the title to rename it, the document ID, Print, Attachments (with a count) and a
//    button for the side panel, which lies over the page like the module menu
//  - item table columns wide enough to read
// Loaded after kard_desk16.js.
(function () {
	const settings = (frappe.boot && frappe.boot.kard_settings) || {};
	if (!cint(settings.enable_theme) || !frappe.session || frappe.session.user === "Guest") return;

	const esc = frappe.utils.escape_html;
	const icon = (name) => `<svg class="icon icon-sm" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
	const store = {
		get(key) {
			try {
				return localStorage.getItem(key);
			} catch (e) {
				return null;
			}
		},
		set(key, value) {
			try {
				localStorage.setItem(key, value);
			} catch (e) {
				// private window: lasts until the next reload
			}
		},
	};

	document.body.classList.add("kard16");

	const start_on = () => {
		const start = frappe.kard_start;
		return !!(start && start.is_enabled && start.is_enabled());
	};

	// ------------------------------------------------------------------ module menu, over the page

	// beside the icon rail only; phones and a floating rail keep Frappe's own behaviour
	const is_overlay = () =>
		window.innerWidth >= 768 && document.body.matches(".dock-pinned.dock-active");
	const menu = () => frappe.app && frappe.app.sidebar;
	const close_menu = () => is_overlay() && menu() && menu().sidebar_expanded && menu().close();

	store.set("desk-sidebar-collapsed", "1"); // Frappe's own key: an overlay always starts closed
	const sidebar_proto = frappe.ui.Sidebar && frappe.ui.Sidebar.prototype;
	if (sidebar_proto && !sidebar_proto.__kard_overlay) {
		sidebar_proto.__kard_overlay = true;
		sidebar_proto.save_collapsed_state = function () {};
		const restore = sidebar_proto.restore_expanded_state;
		sidebar_proto.restore_expanded_state = function () {
			if (!is_overlay()) return restore.apply(this, arguments);
			this.sidebar_expanded = false; // Frappe would open a menu that has no rows
			this.apply_expanded_state();
		};
		// slide only when someone opens or closes it, never while the page loads or the window is resized
		["open", "close"].forEach((name) => {
			const original = sidebar_proto[name];
			sidebar_proto[name] = function () {
				if (is_overlay() && this.sidebar_expanded === (name === "close")) {
					document.body.classList.add("kard-menu-slide");
					document.body.offsetWidth; // the slide starts from where the menu is now
					clearTimeout(this.__kard_slide);
					this.__kard_slide = setTimeout(() => document.body.classList.remove("kard-menu-slide"), 200);
				}
				return original.apply(this, arguments);
			};
		});
	}

	// Frappe draws the menu before the icon rail it belongs to: keep it out of sight until the desk is up
	if (((frappe.boot && frappe.boot.desk_settings) || {}).dock_mode === "Pinned") {
		document.body.classList.add("kard-menu-wait");
		$(document).one("app_ready", () => setTimeout(() => document.body.classList.remove("kard-menu-wait"), 0));
	}

	document.addEventListener(
		"click",
		(e) => {
			if (e.target.closest && !e.target.closest(".body-sidebar, .kard-menu-btn, .es-menu, .modal")) close_menu();
		},
		true
	);
	document.addEventListener("keydown", (e) => e.key === "Escape" && close_menu());
	frappe.router && frappe.router.on && frappe.router.on("change", close_menu);

	// Frappe keeps the phone's folded menu when the window grows (and the other way round): close it afresh
	window.matchMedia("(min-width: 768px)").addEventListener("change", () => {
		const sidebar = menu();
		if (!sidebar || !sidebar.wrapper) return;
		sidebar.sidebar_expanded = false;
		sidebar.apply_expanded_state();
		if (sidebar.prevent_scroll) sidebar.prevent_scroll(); // an open phone menu locks the page's scrolling
	});

	function add_menu_button() {
		const dock = document.querySelector("#desk-dock .dock-utilities");
		if (!dock) return;
		let btn = dock.querySelector(".kard-menu-btn");
		if (!btn) {
			const label = __("Menu of this module");
			btn = $(
				`<button type="button" class="dock-item kard-menu-btn" aria-label="${label}" title="${label}">
					<span class="dock-item-icon">${icon("panel-left")}</span>
				</button>`
			).on("click", () => menu() && menu().toggle_width())[0];
		}
		// under Home and the profile button, which are added on their own
		const home = dock.querySelector(".dock-user") || dock.querySelector(".kard-home-dock");
		if (home ? home.nextElementSibling !== btn : dock.firstElementChild !== btn) {
			home ? home.after(btn) : dock.prepend(btn);
		}
		const sidebar = menu();
		// some pages have no module menu
		btn.classList.toggle("hide", !!(sidebar && sidebar.page_allows_sidebar && !sidebar.page_allows_sidebar()));
	}
	$(document).on("app_ready page-change", () => setTimeout(add_menu_button, 0));

	// big screens: the empty space left of the desk scrolls the page too
	document.body.addEventListener(
		"wheel",
		(e) => {
			if (e.target !== document.body || e.ctrlKey || panel_shown() || (menu() && menu().sidebar_expanded)) return;
			const main = document.querySelector(".main-section");
			main && main.scrollBy(0, e.deltaMode ? e.deltaY * 40 : e.deltaY);
		},
		{ passive: true }
	);

	// ------------------------------------------------------------------ Help: from the module menu to the user menu

	const help_links = (sidebar) => (sidebar.sidebar_header ? sidebar.sidebar_header.get_help_siblings() : []);
	const header_proto = frappe.ui.SidebarHeader && frappe.ui.SidebarHeader.prototype;
	if (header_proto && header_proto.system_items && sidebar_proto && !header_proto.__kard_help) {
		header_proto.__kard_help = true;
		const system_items = header_proto.system_items;
		header_proto.system_items = function () {
			return system_items.call(this).filter((item) => item.name !== "help");
		};
		const user_menu = sidebar_proto.user_menu_options;
		sidebar_proto.user_menu_options = function () {
			const groups = user_menu.call(this);
			// read on every open: part of it is about the page you are on
			const links = () => help_links(this);
			const help = { name: "help", label: __("Help"), icon: "info", submenu: links };
			// the phone Profile page lists these rows but opens no submenus
			if (frappe.is_mobile()) {
				delete help.submenu;
				help.onclick = () => open_sheet(() => ({ title: __("Help"), options: links() }));
			}
			groups.splice(Math.max(groups.length - 1, 0), 0, { group: "", options: [help] });
			return groups;
		};
	}

	// ------------------------------------------------------------------ phones: Start in the tab bar

	// Start has the search box too, so it takes the Search tab's place
	function start_tab(nav) {
		const tab = nav && nav.tabs && nav.tabs.find((t) => t.name === "search");
		if (!tab || !start_on()) return;
		tab.el.classList.add("kard-start-tab");
		tab.el.setAttribute("label", __("Start"));
		// the element draws itself a moment later; only the picture is changed
		const picture = () => tab.el.querySelector("svg use")?.setAttribute("href", "#icon-grid");
		customElements.whenDefined("frappe-mobile-nav-item").then(() => setTimeout(picture, 50));
	}
	document.addEventListener(
		"click",
		(e) => {
			if (!start_on() || !(e.target.closest && e.target.closest(".kard-start-tab"))) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			frappe.kard_start.toggle();
		},
		true
	);
	// Notifications and Profile are pages of their own in Frappe, so a look at them left what you were doing
	const open_sheet = (opts) =>
		frappe
			.require(["bottom_sheet.bundle.js", "bottom_sheet.bundle.css"])
			.then(() => new frappe.ui.BottomSheet(opts()).open());

	const notifications = () => frappe.ui.sidebar_panels && frappe.ui.sidebar_panels.get("notifications");
	let give_back = null;
	// the desktop's own notification list, lent to the sheet while it is open
	function notifications_sheet() {
		const panel = notifications();
		return open_sheet(() => {
			clearTimeout(give_back);
			return {
				header: panel.$header.addClass("kard-in-sheet"),
				content: (sheet) => {
					panel.hide = () => sheet.close(); // its own close button, and picking a notification
					return panel.$body[0];
				},
				height: "full",
				on_open: () => panel.opts.on_open && panel.opts.on_open(),
				on_close: () => {
					delete panel.hide;
					// once the sheet has slid away
					give_back = setTimeout(() => {
						panel.$panel.append(panel.$header.removeClass("kard-in-sheet"), panel.$body);
					}, 250);
				},
			};
		});
	}

	function profile_sheet() {
		const sidebar = menu();
		const options = sidebar
			.user_menu_options()
			.map((group) => ({
				...group,
				options: group.options
					.filter((o) => o.name !== "workspace-selector" && (!o.condition || o.condition()))
					.map((o) => {
						if (o.name === "settings") return { ...o, onclick: () => void frappe.set_route("profile") };
						if (o.name === "help") return { ...o, onclick: undefined, submenu: () => help_links(sidebar) };
						if (o.href) return { ...o, href: undefined, onclick: () => void frappe.set_route(o.href) };
						return { ...o, onclick: () => void o.onclick() };
					}),
			}))
			.filter((group) => group.options.length);
		return open_sheet(() => ({ title: frappe.session.user_fullname, options }));
	}

	document.addEventListener(
		"click",
		(e) => {
			const el = e.target.closest && e.target.closest("frappe-mobile-nav-item");
			const tab = el && mobile_nav && (mobile_nav.tabs || []).find((t) => t.el === el);
			if (!tab || e.ctrlKey || e.metaKey) return;
			const open =
				(tab.name === "notifications" && notifications() && notifications_sheet) ||
				(tab.name === "profile" && menu() && profile_sheet);
			if (!open) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			open();
		},
		true
	);

	// the tab bar arrives later, and only on a phone-sized screen
	let mobile_nav = frappe.ui.mobile_nav;
	Object.defineProperty(frappe.ui, "mobile_nav", {
		configurable: true,
		get: () => mobile_nav,
		set: (nav) => {
			mobile_nav = nav;
			start_tab(nav);
		},
	});
	$(document).on("app_ready page-change", () => start_tab(mobile_nav));

	// ------------------------------------------------------------------ form side panel

	const small = () => window.innerWidth < 992; // below this Frappe has an overlay of its own

	function show_panel(on) {
		document.body.classList.toggle("kard-form-panel", on);
		$(".kard-panel-btn").attr("aria-pressed", String(on));
	}
	const panel_shown = () => document.body.classList.contains("kard-form-panel");
	const close_panel = () => panel_shown() && show_panel(false);

	// anything the panel itself opens (a dialog, a list of names, a preview) leaves it open
	const PANEL_PARTS =
		".layout-side-section, .kard-form-btns, .modal, .es-menu, .dropdown-menu, .popover, .es-popover, .awesomplete, .datepickers-container, .es-toast-container";
	document.addEventListener(
		"click",
		(e) => {
			if (e.target.closest && !e.target.closest(PANEL_PARTS)) close_panel();
		},
		true
	);
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && !document.querySelector(".modal.show")) close_panel();
	});
	frappe.router && frappe.router.on && frappe.router.on("change", close_panel);

	// a file opened from the panel shows beside the form, which the panel would dim and cover
	const files_proto = frappe.ui.form.Attachments && frappe.ui.form.Attachments.prototype;
	if (files_proto && files_proto.show_attachment_preview && !files_proto.__kard_panel) {
		files_proto.__kard_panel = true;
		const show = files_proto.show_attachment_preview;
		files_proto.show_attachment_preview = function () {
			close_panel();
			return show.apply(this, arguments);
		};
	}

	// Menu > Toggle Sidebar does the same as the button
	const toolbar_proto = frappe.ui.form.Toolbar && frappe.ui.form.Toolbar.prototype;
	if (toolbar_proto && !toolbar_proto.__kard_panel) {
		toolbar_proto.__kard_panel = true;
		const original = toolbar_proto.setup_sidebar_toggle;
		toolbar_proto.setup_sidebar_toggle = function (wrapper) {
			if (small()) return original.call(this, wrapper);
			show_panel(!panel_shown());
			$(document.body).trigger("toggleSidebar");
		};
	}

	// ------------------------------------------------------------------ print page

	// small screens: the print settings open over the page, from the left where a desktop has them
	const print_panel = (on) => {
		document.body.classList.toggle("kard-print-panel", on);
		$(".kard-print-settings").attr("aria-pressed", String(on));
	};
	const close_print_panel = () => document.body.classList.contains("kard-print-panel") && print_panel(false);

	function print_button() {
		const page = frappe.pages && frappe.pages.print;
		if (!page || page.querySelector(".kard-print-settings")) return;
		const label = __("Print settings");
		$(`<button type="button" class="kard-print-settings" aria-label="${label}" title="${label}">${icon("sliders-horizontal")}</button>`)
			.on("click", () => print_panel(!document.body.classList.contains("kard-print-panel")))
			.prependTo($(page).find(".page-head .standard-actions").first());
	}
	// Phone width hides the PDF, Email and Form icons. v16 puts them in the ... menu only when the page
	// was opened that narrow, so a window made smaller later lost them.
	function print_menu() {
		const page = frappe.pages && frappe.pages.print && frappe.pages.print.page;
		if (!page || page.__kard_menu) return;
		page.__kard_menu = true;
		const name = (text) => ({ [__("Form")]: __("Back to Form"), [__("PDF")]: __("Download PDF") }[text] || text);
		page.icon_group.find("button").each((i, button) => {
			const label = name(button.title || button.dataset.originalTitle);
			page.add_menu_item(label, () => button.click()).parent().addClass("hidden-lg"); // below 768px only
		});
		page.menu.find(".menu-item-label").each((i, el) => {
			const text = el.textContent.trim();
			if (name(text) !== text) el.textContent = name(text);
		});
		// first in the menu: they are used far more than the rest
		const wanted = [__("Back to Form"), __("Email"), __("Download PDF")];
		const rows = page.menu.children("li");
		wanted.reverse().forEach((label) =>
			rows.filter((i, li) => $(li).find(".menu-item-label").text().trim() === label).prependTo(page.menu)
		);
		// v16 leaves its phone divider after the last row
		page.menu.children(".dropdown-divider").first().insertAfter(page.menu.children("li").eq(2));
	}
	$(document).on("page-change", () => {
		print_button();
		print_menu();
	});
	document.addEventListener(
		"click",
		(e) => {
			const inside = ".print-preview-sidebar, .kard-print-settings, .modal, .es-menu, .awesomplete, .popover";
			if (e.target.closest && !e.target.closest(inside)) close_print_panel();
		},
		true
	);
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && !document.querySelector(".modal.show")) close_print_panel();
	});
	frappe.router && frappe.router.on && frappe.router.on("change", close_print_panel);
	window.matchMedia("(min-width: 992px)").addEventListener("change", close_print_panel);

	// the preview is a sheet of real width: shrink it to the space there is, until someone picks a zoom
	const bar_proto = frappe.ui.PrintPreviewBar && frappe.ui.PrintPreviewBar.prototype;
	if (bar_proto && !bar_proto.__kard_fit) {
		bar_proto.__kard_fit = true;
		const MIN = 0.2;
		bar_proto.set_zoom = function (zoom) {
			this.zoom = Math.min(2, Math.max(MIN, Math.round(zoom * 10) / 10));
			this.apply_zoom();
		};
		bar_proto.fit = function (max = 2) {
			const m = this.metrics();
			const width = this.frame && this.frame.clientWidth;
			if (!m || !width || !m.width) return;
			this.zoom_set_by_user = false; // "Fit" keeps fitting when the window changes
			this.__kard_max = max;
			const margin = width < 768 ? 16 : 64;
			this.zoom = Math.min(max, Math.max(MIN, (width - margin) / m.width));
			this.apply_zoom();
		};
		const attach = bar_proto.attach;
		bar_proto.attach = function (frame) {
			attach.apply(this, arguments);
			const refit = () => !this.zoom_set_by_user && this.fit(this.__kard_max || 1);
			refit();
			if (this.__kard_frame === frame) return;
			this.__kard_frame = frame;
			let width = frame.clientWidth;
			new ResizeObserver(() => {
				if (frame.clientWidth === width) return;
				width = frame.clientWidth;
				refit();
			}).observe(frame);
		};
	}

	// ------------------------------------------------------------------ item tables

	// v16 turns the old "columns: 1" into 60px, too narrow for a price or a date. Widths a user dragged stay.
	const FLOOR = { Currency: 120, Date: 110, Datetime: 150, Float: 90, Int: 80, Percent: 90, Check: 60 };
	const control = frappe.ui.form.ControlTable && frappe.ui.form.ControlTable.prototype;
	if (control && !control.__kard_widths) {
		control.__kard_widths = true;
		const original = control.make;
		control.make = function (...args) {
			const out = original.apply(this, args);
			const grid = this.grid && Object.getPrototypeOf(this.grid);
			if (grid && grid.get_column_width && !grid.__kard_widths) {
				grid.__kard_widths = true;
				const width_of = grid.get_column_width;
				grid.get_column_width = function (df) {
					const width = width_of.call(this, df);
					if (cint(df.width) >= 60) return width;
					return Math.max(width, FLOOR[df.fieldtype] || (cint(df.columns) === 1 ? 100 : 140));
				};
				this.grid.visible_columns = [];
			}
			return out;
		};
	}

	// ------------------------------------------------------------------ form header

	// many buttons wrap onto a second line: what is pinned under the header follows its real height
	const head_size =
		window.ResizeObserver &&
		new ResizeObserver((entries) => {
			const shown = entries.map((e) => e.target).find((el) => el.offsetParent && el.offsetHeight);
			if (shown) document.body.style.setProperty("--kard-head-h", shown.offsetHeight + "px");
		});

	const can_edit_title = (frm) =>
		!!(frm && !frm.is_new() && frm.toolbar && (frm.toolbar.is_title_editable() || frm.toolbar.can_rename()));

	function edit_title(frm) {
		// a form with its own rename dialog (Project)
		if (Object.prototype.hasOwnProperty.call(frm, "rename_doc")) return frm.rename_doc();
		// Frappe opens its dialog from a click on the element it is given
		const el = $("<a>");
		frm.toolbar.setup_editable_title_click_event(el);
		el.triggerHandler("click");
	}

	function refresh_count(frm) {
		const n = ((frm.get_docinfo && frm.get_docinfo()) || {}).attachments?.length || 0;
		frm.page.wrapper.find(".kard-attach-btn .kard-count").text(n || "").toggleClass("hide", !n);
	}

	// a form on a phone has no tab bar
	const lacks_tab_bar = (frm) => frappe.is_mobile() && !frm.meta.issingle && notifications();

	function form_header(frm) {
		const page = frm && frm.page;
		if (!page || !page.wrapper || frm.in_quick_entry) return;
		const head = page.wrapper.find(".page-head").first();
		if (!head.length) return;

		if (head_size) head_size.observe(head[0]);
		page.sidebar && page.sidebar.css("display", ""); // shown or hidden by the body class
		if (lacks_tab_bar(frm)) {
			page.add_menu_item(__("Notifications"), notifications_sheet, true).closest("li").addClass("visible-xs");
		}

		const saved = !frm.is_new();
		const title = saved ? frappe.utils.html2text(cstr(frm.get_title())) : "";
		let id = head.find(".kard-doc-id");
		if (!id.length) {
			id = $(`<button type="button" class="kard-doc-id hidden-xs" title="${__("Copy ID")}"></button>`);
			id.on("click", () => frappe.utils.copy_to_clipboard(id.text()));
			head.find(".title-area .navbar-breadcrumbs").after(id);
		}
		id.text(saved ? frm.doc.name : "").toggleClass("hide", !saved || frm.meta.issingle || title === frm.doc.name);
		head.toggleClass("kard-title-editable", can_edit_title(frm));

		let btns = head.find(".kard-form-btns");
		if (!btns.length) {
			const button = (cls, name, label, extra) =>
				`<button type="button" class="${cls}" aria-label="${esc(label)}" title="${esc(label)}">${icon(name)}${extra || ""}</button>`;
			btns = $(
				`<span class="kard-form-btns hidden-xs">
					${button("kard-print-btn", "printer", __("Print"))}
					${button("kard-attach-btn", "paperclip", __("Attachments"), '<span class="kard-count hide"></span>')}
					${button("kard-panel-btn", "panel-right", __("Side panel: attachments, assign, tags, share"))}
				</span>`
			);
			btns.find(".kard-print-btn").on("click", () => cur_frm && cur_frm.print_doc());
			btns.find(".kard-panel-btn").on("click", () => cur_frm.toolbar.setup_sidebar_toggle(cur_frm.page.sidebar));
			btns.find(".kard-attach-btn").on("click", () => {
				const f = cur_frm;
				if (small()) return f.toolbar.setup_sidebar_toggle(f.page.sidebar);
				if (!f.attachments.get_attachments().length && !panel_shown() && f.has_perm("write")) {
					return f.attachments.new_attachment(); // nothing to look at: go straight to adding one
				}
				show_panel(true);
				f.page.sidebar.find(".form-attachments")[0]?.scrollIntoView({ block: "nearest" });
			});
			head.find(".standard-actions").first().prepend(btns);
			$(frm.wrapper).on("attachments_change", () => cur_frm && refresh_count(cur_frm));
		}
		btns.toggleClass("hide", !saved);
		if (start_on() && !head.find(".kard-start-form").length) {
			$(`<button type="button" class="kard-start-form" aria-label="${__("Start")}">${icon("grid")}</button>`)
				.on("click", () => frappe.kard_start.toggle())
				.prependTo(head.find(".standard-actions").first());
		}
		btns.find(".kard-print-btn").toggleClass("hide", !saved || !frappe.model.can_print_doc(frm));
		btns.find(".kard-attach-btn").toggleClass("hide", !!frm.meta.issingle);
		btns.find(".kard-panel-btn").attr("aria-pressed", String(panel_shown()));
		if (saved) refresh_count(frm);
	}

	$(document).on("form-refresh", (e, frm) => form_header(frm));

	document.addEventListener("click", (e) => {
		const crumb = e.target.closest && e.target.closest('.kard-title-editable .es-breadcrumbs__item[aria-current="page"]');
		if (crumb && window.cur_frm && can_edit_title(cur_frm)) edit_title(cur_frm);
	});
})();
