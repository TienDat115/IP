(function () {
	"use strict";

	var STORAGE_KEY = "chatbot.sidebar.collapsed";
	var shell = document.querySelector(".dashboard-shell");
	if (!shell) return;

	var toggle = shell.querySelector(".sidebar-toggle");
	var nav = shell.querySelector(".sidebar-nav");
	var desktop = window.matchMedia("(min-width: 992px)");

	// Màn hình hẹp: đưa mục đang active của nav cuộn ngang vào giữa tầm nhìn
	function centerActiveLink() {
		if (!nav) return;
		var active = nav.querySelector(".sidebar-link.active");
		if (active && nav.scrollWidth > nav.clientWidth) {
			active.scrollIntoView({ inline: "center", block: "nearest" });
		}
	}

	// Lưu nhãn để gắn tooltip khi thu gọn chỉ còn icon
	var labeledItems = [];
	shell.querySelectorAll(".sidebar-link, .sidebar-signout").forEach(function (item) {
		var text = item.querySelector("span");
		if (text && text.textContent.trim()) {
			labeledItems.push({ el: item, label: text.textContent.trim() });
		}
	});

	function readStored() {
		try {
			return localStorage.getItem(STORAGE_KEY) === "1";
		} catch (e) {
			return false;
		}
	}

	function writeStored(collapsed) {
		try {
			localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
		} catch (e) {
			// Bỏ qua nếu trình duyệt chặn localStorage (vd. chạy file://)
		}
	}

	function apply(collapsed) {
		var isCollapsed = collapsed && desktop.matches;
		shell.classList.toggle("is-collapsed", isCollapsed);

		if (toggle) {
			var label = isCollapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên";
			toggle.setAttribute("aria-expanded", String(!isCollapsed));
			toggle.setAttribute("aria-label", label);
			toggle.setAttribute("title", label);
		}

		labeledItems.forEach(function (item) {
			if (isCollapsed) {
				item.el.setAttribute("title", item.label);
			} else {
				item.el.removeAttribute("title");
			}
		});
	}

	if (toggle) {
		toggle.addEventListener("click", function () {
			var next = !shell.classList.contains("is-collapsed");
			apply(next);
			writeStored(next);
		});
	}

	apply(readStored());

	// Mobile <-> desktop: bỏ thu gọn khi ở mobile, khôi phục lại khi quay về desktop
	var onBreakpointChange = function () {
		apply(readStored());
	};
	if (desktop.addEventListener) {
		desktop.addEventListener("change", onBreakpointChange);
	} else if (desktop.addListener) {
		desktop.addListener(onBreakpointChange);
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", centerActiveLink);
	} else {
		centerActiveLink();
	}
	window.addEventListener("load", centerActiveLink);
})();
