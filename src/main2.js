import "./style.css";
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource } from "mediabunny";
import { getMaxEndFrame, evalSvgFrame, parseViewBox } from "./animator.js";

const DEFAULT_PREFS = { fps: 60, videoScalePercent: 100, bitrateMbps: 8 };
let prefs = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem("qtesvg_prefs") || "{}") };

let keyframes = [
    { var: "ang", easing: "Ease In-Out", start: "0", end: "-58", f0: 0, f1: 60 },
    { var: "ang", easing: "Ease In-Out", start: "-58", end: "0", f0: 60, f1: 120 }
];
let selectedRow = 0;
let isPlaying = false;
let rafId = null;
let lastTickTime = 0;
let lastTemplateHash = "";
let cancelExportFlag = false;

const blobAssetMap = new Map();
const $ = (id) => document.getElementById(id);

const kfBody = $("kfBody");
const svgEditor = $("svgEditor");
const svgStage = $("svgStage");
const frameSlider = $("frameSlider");
const frameLabel = $("frameLabel");
const statusText = $("statusText");
const resStatus = $("resStatus");
const btnPlay = $("btnPlay");

svgEditor.value = `<svg version="1.1" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg"
xmlns:xlink="http://www.w3.org/1999/xlink">
<image x="190" y="40" width="1536" height="1024" href="galvano.avif"/>
<polygon transform="rotate({{ang}} 960 620) translate(960 530)" points="0 -280 20 100 -20 100" fill="#e00"/>
<circle cx="960" cy="620" r="24" fill="#333"/>
</svg>`;

const readAsDataURL = (blob) =>
    new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result || ""));
        r.readAsDataURL(blob);
    });

function svgToImage(xml) {
    return new Promise((res, rej) => {
        const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            res(img);
        };
        img.onerror = (e) => {
            URL.revokeObjectURL(url);
            rej(e);
        };
        img.src = url;
    });
}

function downloadBlob(blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/*
//----------------------------------------------
async function downloadBlob(blob, defaultName) {
    // 1. Native "Save As" folder/filename picker (Chrome, Edge, Brave, Opera)
    if ("showSaveFilePicker" in window) {
        const ext = defaultName.split(".").pop().toLowerCase();
        const mimeMap = {
            mp4: { description: "MP4 Video", accept: { "video/mp4": [".mp4"] } },
            png: { description: "PNG Image", accept: { "image/png": [".png"] } },
            svg: { description: "SVG Vector", accept: { "image/svg+xml": [".svg"] } },
            json: { description: "Project JSON", accept: { "application/json": [".json"] } }
        };

        try {
            const handle = await window.showSaveFilePicker({
                suggestedName: defaultName,
                types: mimeMap[ext] ? [mimeMap[ext]] : []
            });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            return;
        } catch (err) {
            if (err.name === "AbortError") return; // User clicked Cancel
            // Fall through to standard download if blocked (e.g., cross-origin iframe)
        }
    }

    // 2. Fallback for Firefox / Safari (uses browser's default Downloads folder)
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = defaultName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
//----------------------------------------------
*/

function render(forceRebuild = false) {
    const maxF = getMaxEndFrame(keyframes);
    if (Number(frameSlider.max) !== maxF) frameSlider.max = maxF;
    const f = Number(frameSlider.value);
    frameLabel.textContent = `Frame: ${f} / ${maxF}`;

    const rawTemplate = svgEditor.value;
    const evaluatedXml = evalSvgFrame(rawTemplate, keyframes, f);
    const doc = new DOMParser().parseFromString(evaluatedXml, "image/svg+xml");

    if (doc.querySelector("parsererror")) {
        statusText.textContent = "Status: Invalid XML";
        statusText.style.color = "#ff5555";
        return;
    }

    statusText.textContent = "Status: Valid SVG";
    statusText.style.color = "#50fa7b";

    if (forceRebuild || rawTemplate !== lastTemplateHash || !svgStage.querySelector("svg")) {
        svgStage.innerHTML = evaluatedXml;
        lastTemplateHash = rawTemplate;
    } else {
        const liveSvg = svgStage.querySelector("svg");
        const newSvg = doc.querySelector("svg");
        const oldEls = liveSvg?.querySelectorAll("*") || [];
        const newEls = newSvg?.querySelectorAll("*") || [];

        if (oldEls.length === newEls.length) {
            oldEls.forEach((el, i) => {
                const isImg = el.tagName.toLowerCase() === "image";
                for (const attr of newEls[i].attributes) {
                    if (isImg && (attr.name === "href" || attr.name === "xlink:href")) continue;
                    if (el.getAttribute(attr.name) !== attr.value) el.setAttribute(attr.name, attr.value);
                }
                if (!el.children.length && el.textContent !== newEls[i].textContent) {
                    el.textContent = newEls[i].textContent;
                }
            });

        } else {
            svgStage.innerHTML = evaluatedXml;
        }
    }

    const vb = parseViewBox(rawTemplate);
    resStatus.textContent = `${Math.round((vb.w * prefs.videoScalePercent) / 100)}×${Math.round(
        (vb.h * prefs.videoScalePercent) / 100
    )} @ ${prefs.fps}fps`;
}

function rebuildTable() {
    kfBody.innerHTML = "";
    keyframes.forEach((kf, idx) => {
        const tr = document.createElement("tr");
        if (idx === selectedRow) tr.classList.add("selected");
        tr.onclick = () => {
            selectedRow = idx;
            kfBody.querySelectorAll("tr").forEach((r, i) => r.classList.toggle("selected", i === idx));
        };

        const addCell = (field, type = "text") => {
            const td = document.createElement("td");
            const inp = document.createElement("input");
            inp.type = type;
            inp.value = kf[field];
            inp.oninput = () => {
                kf[field] = type === "number" ? Number(inp.value) : inp.value;
                render(false);
            };
            td.appendChild(inp);
            tr.appendChild(td);
        };

        addCell("var");
        addCell("start");
        addCell("end");
        addCell("f0", "number");
        addCell("f1", "number");

        const tdEase = document.createElement("td");
        const sel = document.createElement("select");
        ["Linear", "Ease In-Out", "Ping-Pong"].forEach((opt) => {
            sel.add(new Option(opt, opt, false, kf.easing === opt));
        });
        sel.onchange = () => {
            kf.easing = sel.value;
            render(false);
        };
        tdEase.appendChild(sel);
        tr.appendChild(tdEase);
        kfBody.appendChild(tr);
    });
}

$("btnAddVar").onclick = () => {
    keyframes.push({ var: `v${keyframes.length + 1}`, easing: "Linear", start: "0", end: "100", f0: 0, f1: 120 });
    selectedRow = keyframes.length - 1;
    rebuildTable();
    render(false);
};

$("btnChainVar").onclick = () => {
    const srcIdx = selectedRow >= 0 && selectedRow < keyframes.length ? selectedRow : keyframes.length - 1;
    if (srcIdx < 0) return;
    const prev = keyframes[srcIdx];
    const dur = prev.f1 > prev.f0 ? prev.f1 - prev.f0 : 60;
    keyframes.push({ var: prev.var, easing: prev.easing, start: prev.end, end: prev.end, f0: prev.f1, f1: prev.f1 + dur });
    selectedRow = keyframes.length - 1;
    rebuildTable();
    render(false);
};

$("btnDelVar").onclick = () => {
    if (!keyframes.length) return;
    const idx = selectedRow >= 0 ? selectedRow : keyframes.length - 1;
    keyframes.splice(idx, 1);
    selectedRow = Math.min(idx, keyframes.length - 1);
    rebuildTable();
    render(false);
};

function tick(now) {
    if (!isPlaying) return;
    const interval = 1000 / prefs.fps;
    if (now - lastTickTime >= interval) {
        lastTickTime = now - ((now - lastTickTime) % interval);
        frameSlider.value = (Number(frameSlider.value) + 1) % (getMaxEndFrame(keyframes) + 1);
        render(false);
    }
    rafId = requestAnimationFrame(tick);
}

btnPlay.onclick = () => {
    isPlaying = !isPlaying;
    btnPlay.textContent = isPlaying ? "Pause" : "Play";
    if (isPlaying) {
        lastTickTime = performance.now();
        rafId = requestAnimationFrame(tick);
    } else {
        cancelAnimationFrame(rafId);
    }
};

$("btnStop").onclick = () => {
    isPlaying = false;
    btnPlay.textContent = "Play";
    cancelAnimationFrame(rafId);
    frameSlider.value = 0;
    render(false);
};

frameSlider.oninput = () => render(false);
svgEditor.oninput = () => render(true);

function insertAtCursor(text) {
    svgEditor.setRangeText(text, svgEditor.selectionStart, svgEditor.selectionEnd, "end");
    svgEditor.focus();
    render(true);
}

$("btnInsertColor").onclick = () => insertAtCursor($("colorPicker").value);
$("btnInsertImg").onclick = () => $("fileInsertImg").click();

$("fileInsertImg").onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    blobAssetMap.set(blobUrl, { file, sourceUrl: file.name });

    const img = new Image();
    img.onload = () => insertAtCursor(`<image x="0" y="0" width="${img.width}" height="${img.height}" href="${blobUrl}" />\n`);
    img.src = blobUrl;
    e.target.value = "";
};
//----------------------------------------------------
async function embedBlobAssets(svgText) {
    let result = String(svgText || "");

    // 1. Resolve any in-memory blob: URLs
    for (const [blobUrl, entry] of blobAssetMap) {
        if (!result.includes(blobUrl)) continue;
        const fileObj = entry instanceof Blob ? entry : entry?.file;
        if (fileObj instanceof Blob) {
            result = result.replaceAll(blobUrl, await readAsDataURL(fileObj));
        }
    }

    // 2. Fetch & inline any relative/public image paths (e.g. "galvano.png", "galvano.avif")
    for (const m of result.matchAll(/(<image\b[^>]*?\b(?:xlink:)?href\s*=\s*["'])([^"']+)(["'])/gi)) {
        const url = m[2]; // <-- MUST be m[2] (the captured URL string!)
        if (/^(data:|blob:|file:\/\/|\/home\/)/i.test(url)) continue;
        try {
            const resp = await fetch(url);
            if (resp.ok) {
                result = result.replaceAll(url, await readAsDataURL(await resp.blob()));
            }
        } catch { }
    }

    return result;
}



//------------------------------------------------------
/*
async function embedBlobAssets(svgText) {
    let result = String(svgText || "");
    for (const [blobUrl, entry] of blobAssetMap) {
        if (!result.includes(blobUrl)) continue;
        const fileObj = entry instanceof Blob ? entry : entry?.file;
        if (fileObj instanceof Blob) result = result.replaceAll(blobUrl, await readAsDataURL(fileObj));
    }

    for (const m of result.matchAll(/(<image\b[^>]*?\b(?:xlink:)?href\s*=\s*["'])([^"']+)(["'])/gi)) {
        const url = m[2];
        if (/^(data:|blob:|file:\/\/|\/home\/)/i.test(url)) continue;
        try {
            const resp = await fetch(url);
            if (resp.ok) result = result.replaceAll(url, await readAsDataURL(await resp.blob()));
        } catch { }
    }
    return result;
}*/

function restoreSourceUrls(svgText) {
    let result = String(svgText || "");
    for (const [blobUrl, entry] of blobAssetMap) {
        const cleanUrl = entry instanceof Blob ? entry.name || blobUrl : entry?.sourceUrl || blobUrl;
        result = result.replaceAll(blobUrl, cleanUrl);
    }
    return result;
}

async function resolveLocalImagesInSvg(svgText) {
    let updated = svgText;
    for (const m of svgText.matchAll(/(<image\b[^>]*?\b(?:xlink:)?href\s*=\s*["'])([^"']+)(["'])/g)) {
        const oldPath = m[2];
        if (/^(data:|https?:\/\/|blob:)/i.test(oldPath)) continue;
        try {
            const probe = await fetch(oldPath, { method: "HEAD" });
            if (probe.ok) continue;
        } catch { }

        const fileName = oldPath.split(/[\\/]/).pop();
        if (confirm(`Select "${fileName}" to link "${oldPath}" for preview and export?`)) {
            const file = await new Promise((res) => {
                const inp = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
                inp.onchange = () => res(inp.files?.[0] || null);
                inp.click();
            });
            if (file) {
                const blobUrl = URL.createObjectURL(file);
                blobAssetMap.set(blobUrl, { file, sourceUrl: oldPath });
                updated = updated.replaceAll(oldPath, blobUrl);
            }
        }
    }
    return updated;
}

$("btnSaveProj").onclick = () => {
    const payload = JSON.stringify({ keyframes, svg: restoreSourceUrls(svgEditor.value) }, null, 2);
    downloadBlob(new Blob([payload], { type: "application/json" }), "project.json");
};

$("btnOpenProj").onclick = () => $("fileOpenProj").click();
$("fileOpenProj").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
        const data = JSON.parse(await file.text());
        if (Array.isArray(data.keyframes)) keyframes = data.keyframes;
        if (typeof data.svg === "string") svgEditor.value = await resolveLocalImagesInSvg(data.svg);
        selectedRow = 0;
        rebuildTable();
        render(true);
    } catch (err) {
        alert("Invalid project JSON: " + err.message);
    }
    e.target.value = "";
};

$("btnImportSvg").onclick = () => $("fileImportSvg").click();
$("fileImportSvg").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    svgEditor.value = await resolveLocalImagesInSvg(await file.text());
    render(true);
    e.target.value = "";
};

$("btnSaveSvg").onclick = () => {
    const cleanXml = restoreSourceUrls(evalSvgFrame(svgEditor.value, keyframes, Number(frameSlider.value)));
    downloadBlob(new Blob([cleanXml], { type: "image/svg+xml" }), "frame.svg");
};
//----------------------------------------------------------

async function prepareImageAssets(rawTemplate) {
    const doc = new DOMParser().parseFromString(rawTemplate, "image/svg+xml");
    const imgNodes = [...doc.querySelectorAll("image")];
    const decodedImages = [];

    for (const node of imgNodes) {
        let href = node.getAttribute("href") || node.getAttributeNS("http://w3.org", "href") || "";
        if (!href) continue;

        const blobEntry = blobAssetMap.get(href);
        if (blobEntry) {
            const fileObj = blobEntry instanceof Blob ? blobEntry : blobEntry.file;
            if (fileObj instanceof Blob) href = URL.createObjectURL(fileObj);
        }

        try {
            const img = await new Promise((res, rej) => {
                const i = new Image();
                i.onload = () => res(i);
                i.onerror = rej;
                i.src = href;
            });
            decodedImages.push({
                img,
                xExpr: node.getAttribute("x") || "0",
                yExpr: node.getAttribute("y") || "0",
                wExpr: node.getAttribute("width") || String(img.naturalWidth),
                hExpr: node.getAttribute("height") || String(img.naturalHeight)
            });
        } catch { }
    }

    const vectorOnlyTemplate = rawTemplate.replace(/<image\b[^>]*\/?>/gi, "");
    return { decodedImages, vectorOnlyTemplate };
}

async function renderCompositeFrame(frame, w, h, bgColor, assetCache) {
    const outCanvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const ctx = outCanvas.getContext("2d");

    if (bgColor) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, w, h);
    }

    for (const item of assetCache.decodedImages) {
        const x = parseFloat(evalSvgFrame(item.xExpr, keyframes, frame)) || 0;
        const y = parseFloat(evalSvgFrame(item.yExpr, keyframes, frame)) || 0;
        const iw = parseFloat(evalSvgFrame(item.wExpr, keyframes, frame)) || item.img.naturalWidth;
        const ih = parseFloat(evalSvgFrame(item.hExpr, keyframes, frame)) || item.img.naturalHeight;
        ctx.drawImage(item.img, x, y, iw, ih);
    }

    const fgXml = evalSvgFrame(assetCache.vectorOnlyTemplate, keyframes, frame);
    ctx.drawImage(await svgToImage(fgXml), 0, 0, w, h);
    return outCanvas;
}

$("btnSavePng").onclick = async () => {
    const vb = parseViewBox(svgEditor.value);
    const w = Math.round((vb.w * prefs.videoScalePercent) / 100);
    const h = Math.round((vb.h * prefs.videoScalePercent) / 100);
    const assetCache = await prepareImageAssets(svgEditor.value);
    const canvas = await renderCompositeFrame(Number(frameSlider.value), w, h, null, assetCache);
    canvas.toBlob((blob) => downloadBlob(blob, "frame.png"), "image/png");
};


$("btnCancelExport").onclick = () => {
    cancelExportFlag = true;
};

$("btnExportMp4").onclick = async () => {
    const vb = parseViewBox(svgEditor.value);
    let w = Math.round((vb.w * prefs.videoScalePercent) / 100);
    let h = Math.round((vb.h * prefs.videoScalePercent) / 100);
    const assetCache = await prepareImageAssets(svgEditor.value);
    w += w % 2;
    h += h % 2;

    const totalFrames = getMaxEndFrame(keyframes);
    const exportDialog = $("exportDialog");
    const exportStatus = $("exportStatus");
    const exportProgress = $("exportProgress");

    cancelExportFlag = false;
    exportProgress.max = totalFrames + 1;
    exportProgress.value = 0;
    exportDialog.showModal();

    try {
        const assetCache = await prepareImageAssets(svgEditor.value);
        const outCanvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
        const outCtx = outCanvas.getContext("2d");

        const output = new Output({
            format: new Mp4OutputFormat({ fastStart: "in-memory" }),
            target: new BufferTarget()
        });
        const videoSource = new CanvasSource(outCanvas, {
            codec: "avc",
            bitrate: prefs.bitrateMbps * 1_000_000
        });
        output.addVideoTrack(videoSource, { frameRate: prefs.fps });
        await output.start();

        const frameDur = 1 / prefs.fps;
        for (let f = 0; f <= totalFrames; f++) {
            if (cancelExportFlag) {
                await output.cancel();
                exportDialog.close();
                return;
            }
            exportStatus.textContent = `Encoding frame ${f} of ${totalFrames} (${w}×${h} @ ${prefs.fps}fps)...`;
            exportProgress.value = f;

            const frameCanvas = await renderCompositeFrame(f, w, h, "#ffffff", assetCache);
            outCtx.drawImage(frameCanvas, 0, 0);
            await videoSource.add(f * frameDur, frameDur);
        }


        exportStatus.textContent = "Finalizing MP4 file...";
        await output.finalize();
        exportDialog.close();
        downloadBlob(new Blob([output.target.buffer], { type: "video/mp4" }), "anim.mp4");
    } catch (err) {
        exportDialog.close();
        alert("MP4 Export failed: " + err.message);
    }
};

const prefsDialog = $("prefsDialog");
$("btnPrefs").onclick = () => {
    $("prefFps").value = prefs.fps;
    $("prefScale").value = prefs.videoScalePercent;
    $("prefQuality").value = prefs.bitrateMbps;
    prefsDialog.showModal();
};
$("btnPrefsCancel").onclick = () => prefsDialog.close();
$("btnPrefsOk").onclick = () => {
    prefs.fps = Math.max(1, Number($("prefFps").value) || 60);
    prefs.videoScalePercent = Math.max(10, Number($("prefScale").value) || 100);
    prefs.bitrateMbps = Math.max(1, Number($("prefQuality").value) || 8);
    localStorage.setItem("qtesvg_prefs", JSON.stringify(prefs));
    prefsDialog.close();
    render(false);
};

rebuildTable();
render(true);
