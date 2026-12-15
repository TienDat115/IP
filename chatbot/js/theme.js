(function () {
	"use strict";

	var STORAGE_KEY = "chatbot.theme";
	var OPTIONS = ["light", "dark", "system"];
	var root = document.documentElement;
	var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

	function readPref() {
		try {
			var stored = localStorage.getItem(STORAGE_KEY);
			if (OPTIONS.indexOf(stored) !== -1) return stored;
		} catch (e) {
			// Bỏ qua nếu trình duyệt chặn localStorage (vd. chạy file://)
		}
		return "system";
	}

	function writePref(pref) {
		try {
			localStorage.setItem(STORAGE_KEY, pref);
		} catch (e) {
			// Không lưu được thì vẫn đổi giao diện cho phiên hiện tại
		}
	}

	function resolve(pref) {
		if (pref === "light" || pref === "dark") return pref;
		return media && media.matches ? "dark" : "light";
	}

	var current = readPref();
	var buttons = [];

	function apply(pref) {
		root.setAttribute("data-theme", resolve(pref));
		root.setAttribute("data-theme-pref", pref);
		buttons.forEach(function (btn) {
			var active = btn.getAttribute("data-theme-value") === pref;
			btn.setAttribute("aria-pressed", String(active));
		});
	}

	function bind() {
		buttons = Array.prototype.slice.call(document.querySelectorAll(".theme-option[data-theme-value]"));
		buttons.forEach(function (btn) {
			btn.addEventListener("click", function () {
				var next = btn.getAttribute("data-theme-value");
				current = OPTIONS.indexOf(next) !== -1 ? next : "system";
				apply(current);
				writePref(current);
			});
		});
		apply(current);
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", bind);
	} else {
		bind();
	}

	// Ở chế độ "Hệ thống": tự cập nhật khi cài đặt sáng/tối của máy đổi
	function onSystemChange() {
		if (current === "system") apply(current);
	}

	if (media) {
		if (media.addEventListener) {
			media.addEventListener("change", onSystemChange);
		} else if (media.addListener) {
			media.addListener(onSystemChange);
		}
	}
})();
