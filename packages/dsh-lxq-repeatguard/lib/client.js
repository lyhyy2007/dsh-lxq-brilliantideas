window.__ModuleLoader__.load({ id: "dsh-lxq-repeatguard", factory: function (require) {
"use strict";
var __dshClientBundle = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/client.tsx
  var client_exports = {};
  __export(client_exports, {
    apply: () => apply,
    inject: () => inject
  });
  var import_react = __require("react");
  var import_jsx_runtime = __require("react/jsx-runtime");
  var ENTRY_ID = "dsh-lxq-repeatguard";
  var THRESHOLD_MIN = 1;
  var THRESHOLD_MAX = 9;
  var FIELD = `height:36px;box-sizing:border-box;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:14px;line-height:22px`;
  var CSS = `
.rg-root{display:flex;flex-direction:column;width:100%}
.rg-head{display:flex;align-items:center;gap:12px;padding:2px 0 14px}
.rg-headTitle{flex:1;min-width:0;color:var(--dsw-alias-label-primary);font-size:16px;font-weight:500;line-height:24px}
.rg-headNote{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;white-space:nowrap}
.rg-save{cursor:pointer;flex:none;height:32px;padding:0 16px;border:none;border-radius:16px;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);font-family:inherit;font-size:14px;line-height:22px}
.rg-save:hover{background:var(--dsw-alias-button-primary-hover)}
.rg-row{display:flex;align-items:center;gap:8px;padding:16px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.rg-row--stack{flex-direction:column;align-items:stretch;gap:10px}
.rg-rowText{display:flex;flex-direction:column;flex:1;gap:4px;min-width:0;padding-right:48px}
.rg-rowTitle{color:var(--dsw-alias-label-primary);font-size:14px;font-weight:400;line-height:22px}
.rg-rowDesc{color:var(--dsw-alias-label-tertiary);font-size:12px;font-weight:400;line-height:18px}
.rg-control{display:inline-flex;align-items:center;gap:8px}
.rg-stepper{position:relative;display:inline-flex;justify-content:center;align-items:center;min-width:72px;height:36px;border-radius:18px;background:var(--dsw-alias-bg-module-platform)}
.rg-stepperValue{min-width:18px;text-align:center;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px}
.rg-stepperUnit{color:var(--dsw-alias-label-secondary);font-size:14px;line-height:22px}
.rg-arrows{position:absolute;right:8px;display:flex;flex-direction:column;gap:2px;opacity:0}
.rg-stepper:hover .rg-arrows,.rg-stepper:focus-within .rg-arrows{opacity:1}
.rg-arrow{display:inline-flex;justify-content:center;align-items:center;width:17px;height:12px;padding:0;border:none;border-radius:3px;cursor:pointer;color:var(--dsw-alias-label-primary);background:color-mix(in srgb, var(--dsw-alias-bg-layer-1) 75%, transparent)}
.rg-arrow:hover:not(:disabled){background:var(--dsw-alias-bg-layer-1)}
.rg-arrow:disabled{color:var(--dsw-alias-label-caption);cursor:default}
.rg-switch{position:relative;flex:none;width:40px;height:24px;padding:0;border:none;border-radius:12px;cursor:pointer;background:var(--dsw-alias-bg-module-platform);transition:background .15s ease}
.rg-switch::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground);transition:transform .15s ease}
.rg-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary)}
.rg-switch[aria-checked="true"]::after{transform:translateX(16px)}
.rg-count{display:inline-flex;align-items:center;justify-content:center;min-width:72px;height:36px;padding:0 14px;box-sizing:border-box;border-radius:18px;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px;font-variant-numeric:tabular-nums}
.rg-list{display:flex;flex-direction:column;gap:2px;width:100%;max-height:300px;overflow-y:auto;padding:4px;border-radius:12px;background:var(--dsw-alias-bg-module-platform);box-sizing:border-box}
.rg-item{display:flex;align-items:center;gap:8px;padding:5px 6px 5px 12px;border-radius:8px;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary)}
.rg-item:hover{background:var(--dsw-alias-interactive-bg-hover)}
.rg-itemText{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rg-remove{flex:none;display:inline-flex;justify-content:center;align-items:center;width:24px;height:24px;padding:0;border:none;border-radius:12px;cursor:pointer;background:transparent;color:var(--dsw-alias-label-tertiary)}
.rg-remove:hover{background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary)}
.rg-empty{padding:10px 12px;color:var(--dsw-alias-label-caption);font-size:13px;line-height:20px}
.rg-addRow{display:flex;align-items:center;gap:8px;width:100%}
.rg-input{flex:1;min-width:0;${FIELD}}
.rg-summaryInput{flex:none;width:260px;${FIELD}}
.rg-textarea{width:100%;min-height:84px;box-sizing:border-box;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:14px;line-height:22px;resize:vertical}
.rg-input:focus,.rg-summaryInput:focus,.rg-textarea:focus{outline:none;border-color:var(--dsw-alias-border-l4)}
.rg-button{cursor:pointer;flex:none;height:32px;padding:0 14px;border:none;border-radius:16px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:14px;line-height:22px}
.rg-button:hover{background:var(--dsw-alias-interactive-bg-active)}
`;
  var STYLE_TAG = "dsh-lxq-repeatguard/panel.css";
  function injectStyle() {
    if (typeof document === "undefined" || document.querySelector(`style[data-plugin-css="${STYLE_TAG}"]`) !== null) {
      return;
    }
    const tag = document.createElement("style");
    tag.dataset.plugin = "dsh-lxq-repeatguard";
    tag.dataset.pluginCss = STYLE_TAG;
    tag.textContent = CSS;
    document.head.appendChild(tag);
  }
  function Stepper({ value, min, max, unit, label, onChange }) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "rg-control", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "rg-stepper", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "rg-stepperValue", children: value }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "rg-arrows", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "rg-arrow",
              "aria-label": `\u589E\u5927${label}`,
              disabled: value >= max,
              onClick: () => {
                onChange(value + 1);
              },
              children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: "9", height: "9", viewBox: "0 0 9 9", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "path",
                {
                  d: "M1.4 6.2 4.5 3.1l3.1 3.1",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: "1.4",
                  strokeLinecap: "round",
                  strokeLinejoin: "round"
                }
              ) })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "rg-arrow",
              "aria-label": `\u51CF\u5C0F${label}`,
              disabled: value <= min,
              onClick: () => {
                onChange(value - 1);
              },
              children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: "9", height: "9", viewBox: "0 0 9 9", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "path",
                {
                  d: "M1.4 2.8 4.5 5.9l3.1-3.1",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: "1.4",
                  strokeLinecap: "round",
                  strokeLinejoin: "round"
                }
              ) })
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "rg-stepperUnit", children: unit })
    ] });
  }
  function Switch({ checked, label, onChange }) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        role: "switch",
        "aria-checked": checked,
        "aria-label": label,
        className: "rg-switch",
        onClick: () => {
          onChange(!checked);
        }
      }
    );
  }
  function FragmentList({ items, draft, onDraft, onAdd, onRemove }) {
    function handleKey(event) {
      if (event.key === "Enter") {
        event.preventDefault();
        onAdd();
      }
    }
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-list", children: [
        items.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-empty", children: "\u8868\u662F\u7A7A\u7684\uFF0C\u4E0D\u4F1A\u62E6\u622A\u4EFB\u4F55\u77ED\u53E5\u3002" }) : null,
        items.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "rg-itemText", children: item }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "rg-remove",
              "aria-label": `\u5220\u9664 ${item}`,
              onClick: () => {
                onRemove(index);
              },
              children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: "12", height: "12", viewBox: "0 0 12 12", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "path",
                {
                  d: "M3 3l6 6M9 3l-6 6",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: "1.4",
                  strokeLinecap: "round"
                }
              ) })
            }
          )
        ] }, `${item}#${String(index)}`))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-addRow", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "input",
          {
            className: "rg-input",
            value: draft,
            placeholder: "\u65B0\u589E\u77ED\u53E5\uFF0C\u8FDE\u6807\u70B9\u4E00\u8D77\u5199\uFF0C\u56DE\u8F66\u6DFB\u52A0",
            onChange: (event) => {
              onDraft(event.target.value);
            },
            onKeyDown: handleKey
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "rg-button", onClick: onAdd, children: "\u6DFB\u52A0" })
      ] })
    ] });
  }
  function Form({ initial, count, onReset, onSave }) {
    const [items, setItems] = (0, import_react.useState)(initial.fragments);
    const [limit, setLimit] = (0, import_react.useState)(initial.threshold);
    const [inlineRepeat, setInlineRepeat] = (0, import_react.useState)(initial.inlineRepeat);
    const [resumeText, setResumeText] = (0, import_react.useState)(initial.resumeText);
    const [resumeSummary, setResumeSummary] = (0, import_react.useState)(initial.resumeSummary);
    const [draft, setDraft] = (0, import_react.useState)("");
    const [note, setNote] = (0, import_react.useState)("");
    function add() {
      const value = draft.trim();
      if (value === "") {
        return;
      }
      setItems([...items, value]);
      setDraft("");
      setNote("");
    }
    function remove(index) {
      setItems(items.filter((_, at) => at !== index));
      setNote("");
    }
    function save() {
      setNote("\u4FDD\u5B58\u4E2D\u2026");
      onSave({
        fragments: [...items],
        threshold: limit,
        inlineRepeat,
        resumeText,
        resumeSummary,
        count
      }).then(() => {
        setNote("\u5DF2\u4FDD\u5B58");
      }).catch((error) => {
        setNote(`\u4FDD\u5B58\u5931\u8D25\uFF1A${String(error)}`);
      });
    }
    function reset() {
      onReset().then(() => {
        setNote("\u8BA1\u6570\u5DF2\u6E05\u96F6");
      }).catch((error) => {
        setNote(`\u6E05\u96F6\u5931\u8D25\uFF1A${String(error)}`);
      });
    }
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-root", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "rg-headTitle", children: "\u5E9F\u8BDD\u6253\u65AD" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "rg-headNote", children: note }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "rg-save", onClick: save, children: "\u4FDD\u5B58" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-rowText", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowTitle", children: "\u7D2F\u8BA1\u62E6\u622A" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowDesc", children: "\u91CD\u590D\u6253\u65AD\u8BA1\u6570" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "rg-control", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "rg-count", children: [
            count,
            " \u6B21"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "rg-button", onClick: reset, children: "\u6E05\u96F6" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-rowText", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowTitle", children: "\u8FDE\u7EED\u547D\u4E2D\u6B21\u6570" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowDesc", children: "\u5FAA\u73AF\u6B21\u6570\u4E0A\u9650\uFF1B\u586B 1 \u8868\u793A\u53D1\u73B0\u5373\u62E6" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          Stepper,
          {
            value: limit,
            min: THRESHOLD_MIN,
            max: THRESHOLD_MAX,
            unit: "\u6B21",
            label: "\u8FDE\u7EED\u547D\u4E2D\u6B21\u6570",
            onChange: (next) => {
              setLimit(next);
              setNote("");
            }
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-rowText", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowTitle", children: "\u884C\u5185\u91CD\u590D\u68C0\u6D4B" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowDesc", children: '\u62E6\u622A\u7C7B\u4F3C"\u597D\u3002\u597D\u3002\u597D\u3002"\u7684\u884C\u5185\u5FAA\u73AF\uFF1B\u5173\u95ED\u65F6\u53EA\u68C0\u6D4B\u72EC\u7ACB\u6BB5\u843D\u3002' })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          Switch,
          {
            checked: inlineRepeat,
            label: "\u884C\u5185\u91CD\u590D\u68C0\u6D4B",
            onChange: (next) => {
              setInlineRepeat(next);
              setNote("");
            }
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-row rg-row--stack", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-rowText", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowTitle", children: "\u62E6\u622A\u77ED\u53E5" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowDesc", children: "\u6807\u70B9\u4E0D\u53EF\u7701\u7565" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          FragmentList,
          {
            items,
            draft,
            onDraft: setDraft,
            onAdd: add,
            onRemove: remove
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-row rg-row--stack", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-rowText", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowTitle", children: "\u62E6\u622A\u63D0\u793A\u8BCD" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowDesc", children: "\u622A\u65AD\u540E\u4E0A\u4E0B\u6587\u6CE8\u5165\u7684\u63D0\u793A\u8BCD" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "textarea",
          {
            className: "rg-textarea",
            value: resumeText,
            onChange: (event) => {
              setResumeText(event.target.value);
              setNote("");
            }
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "rg-rowText", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowTitle", children: "\u62E6\u622A\u6458\u8981" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-rowDesc", children: "\u4E0A\u4E0B\u6587\u6CE8\u5165\u7684\u7B80\u4ECB\u4FE1\u606F\uFF0C\u4EC5\u7528\u6237\u53EF\u89C1" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "input",
          {
            className: "rg-summaryInput",
            value: resumeSummary,
            onChange: (event) => {
              setResumeSummary(event.target.value);
              setNote("");
            }
          }
        )
      ] })
    ] });
  }
  var inject = ["slots", "configForms"];
  function apply(ctx) {
    injectStyle();
    const form = ctx.configForms.get(ENTRY_ID);
    function Panel() {
      const [snapshot, setSnapshot] = (0, import_react.useState)(() => form.getSnapshot());
      (0, import_react.useEffect)(
        () => form.subscribe(() => {
          setSnapshot(form.getSnapshot());
        }),
        []
      );
      const value = snapshot.value;
      if (snapshot.status !== "ready" || value === void 0) {
        return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "rg-empty", children: `\u914D\u7F6E\u5C1A\u672A\u5C31\u7EEA\uFF08${snapshot.status}\uFF09` });
      }
      return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        Form,
        {
          initial: value,
          count: value.count,
          onReset: async () => {
            await form.set("count", 0);
          },
          onSave: async (next) => {
            await form.set("fragments", next.fragments);
            await form.set("threshold", next.threshold);
            await form.set("inlineRepeat", next.inlineRepeat);
            await form.set("resumeText", next.resumeText);
            await form.set("resumeSummary", next.resumeSummary);
          }
        }
      );
    }
    ctx.slots.inject(
      "settings.section",
      () => ctx.slots.register(
        { name: "settings.section", id: "repeat-guard", order: 100, label: "\u5E9F\u8BDD\u6253\u65AD" },
        Panel
      )
    );
  }
  return __toCommonJS(client_exports);
})();
return __dshClientBundle; } });
