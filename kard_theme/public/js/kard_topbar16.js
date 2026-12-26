// Frappe v16 layout, closer to what we had on v15:
//  - a top bar with a real search box, and a button that shows or hides the module menu
//  - the module menu starts closed, so lists and tables get its width
//  - form header: click the title to rename it, the document ID, Print, Attachments (with a count) and a
//    button for the side panel. The panel starts closed and each browser remembers the choice.
//  - item table columns wide enough to read
// Loaded after kard_desk16.js. Phones keep Frappe's own layout.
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

	// ------------------------------------------------------------------ module menu: closed until asked for

	const MENU_KEY = "desk-sidebar-collapsed"; // Frappe's own key
	if (store.get(MENU_KEY) === null) store.set(MENU_KEY, "1");

	// ------------------------------------------------------------------ top bar

	const start_takes_search = () => {
		const v = (frappe.boot.kard_start || {}).replace_awesomebar;
		const start = frappe.kard_start;
		return !!(start && start.is_enabled && start.is_enabled() && (v === undefined || v === null || cint(v)));
	};

	function open_search() {
		if (!start_takes_search()) {
			document.querySelector(".navbar-modal-search-mobile")?.click();
			return;
		}
		const panel = frappe.kard_start._panel;
		// closing the panel can hand the focus straight back to the box
		if (panel && (panel.is_open || Date.now() - (panel.closed_at || 0) < 300)) return;
		frappe.kard_start.open();
	}

	function make_topbar() {
		const header = document.querySelector(".main-section > header");
		if (!header || document.getElementById("kard-topbar")) return;
		const mac = frappe.utils.is_mac && frappe.utils.is_mac();
		const bar = $(`
			<div id="kard-topbar">
				<button type="button" class="kard-topbar-menu" aria-label="${__("Show or hide menu")}"
					title="${__("Show or hide menu")}">${icon("menu")}</button>
				<button type="button" id="kard-top-search" aria-haspopup="dialog">
					${icon("search")}
					<span class="ellipsis">${__("Search or type a command")}</span>
					<kbd>${mac ? "⌘K" : "Ctrl+K"}</kbd>
				</button>
				<span class="kard-topbar-end"></span>
			</div>`);
		bar.find(".kard-topbar-menu").on("click", () => frappe.app.sidebar && frappe.app.sidebar.toggle_width());
		bar.find("#kard-top-search").on("click", open_search);
		bar.appendTo(header);
		document.body.classList.add("kard-has-topbar");
	}

	// ------------------------------------------------------------------ form side panel

	const PANEL_KEY = "kard-form-panel";
	const small = () => frappe.utils.is_xs() || frappe.utils.is_sm();

	function show_panel(on) {
		document.body.classList.toggle("kard-form-panel", on);
		store.set(PANEL_KEY, on ? "1" : "0");
		$(".kard-panel-btn").attr("aria-pressed", String(on));
	}
	const panel_shown = () => document.body.classList.contains("kard-form-panel");
	document.body.classList.toggle("kard-form-panel", store.get(PANEL_KEY) === "1");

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

	function form_header(frm) {
		const page = frm && frm.page;
		if (!page || !page.wrapper || frm.in_quick_entry) return;
		const head = page.wrapper.find(".page-head").first();
		if (!head.length) return;

		if (head_size) head_size.observe(head[0]);
		page.sidebar && page.sidebar.css("display", ""); // shown or hidden by the body class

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

	$(document).on("app_ready", make_topbar);
	$(document).on("page-change", make_topbar);
})();
