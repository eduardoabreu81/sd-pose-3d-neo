// Pose 3D for Forge Neo - the loader. Forge runs this file as a classic script; the panel itself is a set of ES modules
// (pose3d/app.js and the Three.js it imports), loaded the first time the panel is opened so that closed, it costs nothing.
// This file connects the panel to the page: the size of the picture, and the ControlNet units it sends its image to.

(function () {
    "use strict";

    // where the extension is served from: this script's own address, file=extensions/<folder>/javascript/pose3d.js?<mtime>
    const SELF = document.currentScript?.src || "";
    // (import() takes a full address: a relative one without ./ would be read as a package name)
    const BASE = new URL(SELF.includes("/javascript/pose3d.js") ? SELF.replace(/javascript\/pose3d\.js.*$/, "") : "file=extensions/sd-pose-3d-neo/", document.baseURI).href;
    const STAMP = (SELF.split("?")[1] || String(Date.now())).replace(/[^0-9.]/g, "");

    // the model a unit is set to when it has none, for each kind of picture the panel sends
    const MODEL_HINTS = {
        model: [/3dpose(?!_outline)/i, /3dpose/i],
        openpose: [/openpose/i],
        openpose_hands: [/openpose/i],
        depth: [/depth/i],
        mask: [],
    };
    // one ControlNet for every kind of control, except the shaded 3D model; not one that names another model family
    const UNION = /^(?!.*(?:qwen|z[-_ ]?image|minimax|krea|flux)).*(?:union|promax)/i;

    // the names to look for, best first
    function modelHints(app, mode) {
        const hints = [...(MODEL_HINTS[mode] || [])];
        if (mode === "model" || !hints.length) return hints;
        // the other ControlNets do not fit Qwen-Image 2.1, whatever their names say
        const checkpoint = app.querySelector("#setting_sd_model_checkpoint input")?.value || "";
        if (/qwen.*2[._]?1/i.test(checkpoint)) hints.unshift(/qwen.*2[._]?1.*union/i);
        return [...hints, UNION];
    }

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    function numberOf(app, id, fallback) {
        const input = app.querySelector(`#${id} input[type=number]`);
        const v = input ? parseFloat(input.value) : NaN;
        return v > 0 ? v : fallback;
    }

    function unitPrefix(tab, unit) {
        return `${tab}_controlnet_ControlNet-${unit}`;
    }

    function controlNetUnits(app, tab) {
        const units = [];
        app.querySelectorAll(`[id^="${tab}_controlnet_ControlNet-"][id$="_input_image"]`).forEach((node) => {
            const m = node.id.match(/ControlNet-(\d+)_input_image$/);
            if (m) units.push(Number(m[1]));
        });
        return units.sort((a, b) => a - b);
    }

    // Gradio 4's dropdown: its list shows on focus; an option is picked on mousedown
    async function pickModel(app, prefix, mode) {
        const box = app.querySelector(`#${prefix}_controlnet_model_dropdown`);
        const input = box?.querySelector("input");
        if (!input) return null;
        const current = input.value.trim();
        if (current && current !== "None") return null;
        const hints = modelHints(app, mode);
        if (!hints.length) return null;
        input.dispatchEvent(new Event("focus"));
        input.focus();
        await sleep(80);
        // each option carries its value as aria-label
        const options = [...box.querySelectorAll("ul.options li[role=option]")];
        let chosen = null;
        for (const hint of hints) {
            chosen = options.find((li) => hint.test(li.getAttribute("aria-label") || ""));
            if (chosen) break;
        }
        if (chosen) chosen.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        input.blur();
        input.dispatchEvent(new Event("blur"));
        return chosen ? chosen.getAttribute("aria-label") : null;
    }

    async function sendToControlNet(app, tab, blob, unit, mode) {
        const prefix = unitPrefix(tab, unit);
        const canvas = app.querySelector(`#${prefix}_input_image .forge-container`);
        if (!canvas) throw new Error(`ControlNet unit ${unit + 1} was not found on the page.`);

        // open ControlNet and show the unit, so that what changed is in front of the user
        const accordion = app.querySelector(`#${tab}_controlnet .label-wrap`);
        if (accordion && !accordion.classList.contains("open")) accordion.click();
        const tabs = app.querySelectorAll(`#${tab}_controlnet_tabs > .tab-nav button, #${tab}_controlnet_tabs [role=tab]`);
        if (tabs[unit]) tabs[unit].click();
        await sleep(50);

        // ForgeCanvas takes a file dropped on it
        const file = new File([blob], `pose3d_${mode}.png`, { type: "image/png" });
        const dt = new DataTransfer();
        dt.items.add(file);
        canvas.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
        await sleep(150);

        const enable = app.querySelector(`#${prefix}_controlnet_enable_checkbox input[type=checkbox]`);
        if (enable && !enable.checked) enable.click();

        const model = await pickModel(app, prefix, mode);
        const current = app.querySelector(`#${prefix}_controlnet_model_dropdown input`)?.value.trim();
        let msg = `Sent to ControlNet unit ${unit + 1}`;
        if (model) msg += `, model ${model}`;
        else if (!current || current === "None") msg += " (pick its model)";
        return `${msg}.`;
    }

    function initPanel(host) {
        const app = gradioApp();
        const tab = host.dataset.tab;
        let panel = null;
        let loading = false;
        let lastSize = "";

        const getSize = () => ({ w: numberOf(app, `${tab}_width`, 1024), h: numberOf(app, `${tab}_height`, 1024) });

        async function mount() {
            if (panel || loading) return;
            loading = true;
            host.textContent = "Loading Pose 3D…";
            try {
                const { mountPose3D } = await import(`${BASE}pose3d/app.js?${STAMP}`);
                host.textContent = "";
                const promptBox = () => app.querySelector(`#${tab}_prompt textarea`);
                panel = mountPose3D(host, {
                    getSize,
                    controlNetUnits: () => controlNetUnits(app, tab),
                    sendToControlNet: (blob, unit, mode) => sendToControlNet(app, tab, blob, unit, mode),
                    getPrompt: () => promptBox()?.value ?? null,
                    setPrompt: (text) => {
                        const box = promptBox();
                        if (!box) return;
                        box.value = text;
                        // Gradio keeps its own copy of the text: it reads it on input
                        box.dispatchEvent(new Event("input", { bubbles: true }));
                    },
                });
                lastSize = JSON.stringify(getSize());
            } catch (e) {
                console.error("[Pose 3D]", e);
                host.textContent = `Pose 3D could not load: ${e.message || e}`;
            } finally {
                loading = false;
            }
        }

        // shown: the first time it loads, after that the view and preview catch up with what changed while closed
        new IntersectionObserver((entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            if (!panel) mount();
            else {
                panel.refreshUnits();
                panel.visible();
            }
        }).observe(host);

        // Width and Height also change without an input event (the swap button, a preset), so the open panel checks
        const check = () => {
            if (!panel || !host.offsetParent) return;
            const size = JSON.stringify(getSize());
            if (size !== lastSize) {
                lastSize = size;
                panel.sizeChanged();
            }
        };
        for (const id of [`${tab}_width`, `${tab}_height`]) app.querySelector(`#${id}`)?.addEventListener("input", check);
        setInterval(check, 1000);
        // what Send would add to the prompt depends on the prompt
        let promptTimer = null;
        app.querySelector(`#${tab}_prompt textarea`)?.addEventListener("input", () => {
            clearTimeout(promptTimer);
            promptTimer = setTimeout(() => panel?.promptChanged?.(), 300);
        });
    }

    // Gradio 6 mounts an accordion's children only when it is first opened, after onUiLoaded:
    // the hosts are looked for again on every UI update, the ready flag keeps each one initialized once
    function mountHosts() {
        gradioApp().querySelectorAll(".pose3d[data-tab]").forEach((host) => {
            if (!host.dataset.ready) {
                host.dataset.ready = "1";
                initPanel(host);
            }
        });
    }
    onUiLoaded(() => {
        mountHosts();
    });
    if (typeof onAfterUiUpdate === "function") onAfterUiUpdate(mountHosts);
})();
