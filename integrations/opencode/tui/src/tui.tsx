import { Plugin } from "@opencode/plugin/tui"
import { createMemo } from "solid-js"
import { formatEmissionsBadge, formatEmissionsBreakdown } from "./formatter.js"
import { estimateSessionMessages } from "./tracker.js"
import type { OpenCodeEmissionsPluginOptions } from "./types.js"

/**
 * Creates the OpenCode V2 TUI plugin that renders live session emissions in the
 * right sidebar (`sidebar.content` slot) and exposes a `ctrl+e` breakdown command.
 */
export function createOpenCodeEmissionsTuiPlugin(
  options: OpenCodeEmissionsPluginOptions = {},
): Plugin.Definition {
  return Plugin.define({
    id: "eco.emissions",
    setup(context) {
      const region =
        options.region ??
        (typeof context.options.region === "string" ? context.options.region : undefined)

      const getSummary = (sessionID: string) =>
        estimateSessionMessages(context.data.session.message.list(sessionID), {
          defaultRegion: region,
          estimateOptions: options.estimateOptions,
        })

      context.keymap.layer(() => ({
        mode: "global",
        commands: [
          {
            id: "eco.show-emissions",
            title: "Show Emissions",
            bind: "ctrl+e",
            palette: true,
            run: () => {
              const route = context.ui.router.current()
              if (route.type !== "session") {
                context.ui.toast.show({
                  title: "Emissions",
                  message: "Open a session to view emissions.",
                  variant: "info",
                  duration: 4000,
                })
                return
              }

              const summary = getSummary(route.sessionID)
              context.ui.toast.show({
                title: "Session Emissions",
                message: formatEmissionsBreakdown(summary),
                variant: "info",
                duration: 8000,
              })
            },
          },
        ],
      }))

      return context.ui.slot({
        append: "sidebar.content",
        render: ({ sessionID }) => {
          const summary = createMemo(() => getSummary(sessionID))
          return (
            <box flexDirection="column">
              <text fg={context.theme.text.base}>Emissions</text>
              <text fg={context.theme.text.muted}>{formatEmissionsBadge(summary())}</text>
            </box>
          )
        },
      })
    },
  })
}

export default createOpenCodeEmissionsTuiPlugin()
