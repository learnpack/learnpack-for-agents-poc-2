import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import "./base.css";

export type Body = Record<string, any>;
type HostContext = ReturnType<App["getHostContext"]>;

export interface ViewHandlers {
  /** Arguments the model called the tool with (e.g. the `session`). */
  onInput?: (args: Record<string, unknown>) => void;
  /** The tool result's structuredContent, plus the name of the tool that produced it. */
  onResult: (body: Body, tool: string | undefined) => void;
}

/** Connects a view to the host, keeps it on the host's theme and routes tool data to the view. */
export async function startView(name: string, handlers: ViewHandlers): Promise<App> {
  const app = new App({ name, version: "0.1.0" });
  let tool: string | undefined;

  const applyContext = (ctx: HostContext) => {
    if (!ctx) return;
    if (ctx.theme) applyDocumentTheme(ctx.theme);
    if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
    if (ctx.toolInfo?.tool.name) tool = ctx.toolInfo.tool.name;
  };

  app.onhostcontextchanged = applyContext;
  app.ontoolinput = ({ arguments: args }) => handlers.onInput?.(args ?? {});
  app.ontoolresult = ({ structuredContent }) => {
    if (structuredContent) handlers.onResult(structuredContent as Body, tool);
  };

  await app.connect();
  applyContext(app.getHostContext());
  return app;
}

export { h, plural, rich } from "./dom.js";
