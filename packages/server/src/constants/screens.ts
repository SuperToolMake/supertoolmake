import { utils } from "@supertoolmake/backend-core"
import type { AppNavigation, Component, Screen } from "@supertoolmake/types"

export const ONBOARDING_WELCOME_SCREEN_NAME = "onboarding-welcome-screen"

const docs = "https://supertoolmake.com/docs/"
const background = "#0B111B"
const white = "#F5F8FF"
const secondary = "#B7C6D9"
const cyan = "#74E9FF"
const blue = "#83BFFF"
const mint = "#87F7C1"

export const createOnboardingNavigation = (): AppNavigation => ({
  navigation: "Top",
  title: "SuperToolMake",
  navWidth: "Medium",
  navBackground: background,
  navTextColor: white,
  logoHeight: 28,
  logoLinkUrl: docs,
  openLogoLinkInNewTab: true,
  links: [],
})

const padding = ({
  vertical,
  horizontal = vertical,
}: {
  vertical: number
  horizontal?: number
}) => ({
  "padding-top": `${vertical}px`,
  "padding-bottom": `${vertical}px`,
  "padding-left": `${horizontal}px`,
  "padding-right": `${horizontal}px`,
})

const border = ({ color, radius = "0.5rem" }: { color: string; radius?: string }) => ({
  "border-radius": radius,
  "border-color": color,
  "border-style": "solid",
  "border-width": "1px",
})

interface ComponentOptions {
  kind: "container" | "textv2" | "iconphosphor" | "tag" | "link"
  name: string
  styles?: Record<string, string>
  props: Record<string, unknown>
}

const component = ({ kind, name, styles = {}, props }: ComponentOptions): Component => ({
  _id: `c${utils.newid()}`,
  _component: `@budibase/standard-components/${kind}`,
  _instanceName: name,
  _styles: { normal: styles, hover: {}, active: {}, selected: {} },
  ...props,
})

interface ContainerOptions {
  name: string
  children: Component[]
  styles?: Record<string, string>
  hAlign?: "stretch" | "center" | "left"
  vAlign?: "top" | "middle" | "stretch"
  gap?: "N" | "S" | "M"
  size?: "shrink" | "grow"
  wrap?: boolean
  direction?: "column" | "row"
}

const container = ({
  name,
  children,
  styles,
  direction = "column",
  ...options
}: ContainerOptions) =>
  component({
    kind: "container",
    name,
    styles,
    props: {
      _children: children,
      layout: "flex",
      direction,
      hAlign: direction === "row" ? "left" : "stretch",
      vAlign: direction === "row" ? "middle" : "top",
      gap: "S",
      size: "shrink",
      wrap: false,
      ...options,
    },
  })

const row = (options: ContainerOptions) => container({ ...options, direction: "row" })

interface TextOptions {
  name: string
  text: string
  size?: number
  color?: string
  align?: "left" | "center"
}

const text = ({ name, text, size = 18, color = white, align = "left" }: TextOptions) =>
  component({
    kind: "textv2",
    name,
    props: { text, size: `${size}px`, color, align },
  })

interface IconOptions {
  name: string
  icon: string
  color: string
  size?: number
  weight?: "regular" | "fill"
}

const icon = ({ name, icon, color, size = 20, weight = "regular" }: IconOptions) =>
  component({ kind: "iconphosphor", name, props: { icon, color, size, weight } })

interface ExampleOptions {
  name: string
  borderColor: string
  header: string
  title: string
  symbol: string
  color: string
  action: IconOptions
  rows: Component[]
}

const example = ({
  name,
  borderColor,
  header,
  title,
  symbol,
  color,
  action,
  rows,
}: ExampleOptions) =>
  container({
    name,
    vAlign: "stretch",
    styles: {
      width: "254px",
      height: "166px",
      background: "#172537",
      ...padding({ vertical: 12 }),
      ...border({ color: borderColor }),
      "box-shadow": "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)",
    },
    children: [
      row({
        name: header,
        hAlign: "stretch",
        children: [
          row({
            name: title,
            children: [
              icon({ name: `${title} icon`, icon: symbol, color }),
              text({ name: "Panel title", text: `**${title}**` }),
            ],
          }),
          icon(action),
        ],
      }),
      ...rows,
    ],
  })

const field = ({ name, symbol, type }: { name: string; symbol: string; type: string }) =>
  row({
    name,
    hAlign: "stretch",
    children: [
      row({
        name: `${name} field`,
        children: [
          icon({ name: "Field type", icon: symbol, color: cyan, size: 17 }),
          text({ name: "Column", text: name, size: 14 }),
        ],
      }),
      text({ name: "Type", text: type, size: 14, color: secondary }),
    ],
  })

const input = ({ symbol, value }: { symbol: string; value: string }) =>
  row({
    name: value,
    styles: {
      background: "#0E192A",
      ...border({ color: "#324D6B", radius: "0.25rem" }),
      ...padding({ vertical: 4, horizontal: 8 }),
    },
    children: [
      icon({ name: "Input icon", icon: symbol, color: blue, size: 16 }),
      text({ name: "Value", text: value, size: 14 }),
    ],
  })

interface RoleOptions {
  name: string
  symbol: string
  permission: string
  color: string
  fill: string
}

const role = ({ name, symbol, permission, color, fill }: RoleOptions) =>
  row({
    name,
    hAlign: "stretch",
    children: [
      row({
        name: "Role",
        children: [
          icon({ name: "User icon", icon: symbol, color, size: 19 }),
          text({ name: "Role name", text: name, size: 14 }),
        ],
      }),
      component({
        kind: "tag",
        name: permission,
        props: { text: permission, color: fill, textColor: color, size: "S" },
      }),
    ],
  })

interface GuideOptions {
  step: string
  name: string
  title: string
  summary: string
  link: string
  path: string
  color: string
  tint: string
  preview: Component
}

const guide = ({ step, name, title, summary, link, path, color, tint, preview }: GuideOptions) =>
  container({
    name: `${name} guide`,
    size: "grow",
    gap: "N",
    styles: {
      background: "#151F2E",
      width: "296px",
      ...padding({ vertical: 12 }),
      ...border({ color: "#2F4056", radius: "1rem" }),
    },
    children: [
      container({
        name: `${name} example`,
        hAlign: "center",
        vAlign: "middle",
        styles: {
          background: tint,
          height: "200px",
          ...padding({ vertical: 12, horizontal: 8 }),
          "border-radius": "0.5rem",
        },
        children: [preview],
      }),
      container({
        name: `${name} details`,
        styles: padding({ vertical: 16, horizontal: 12 }),
        children: [
          text({ name: "Step", text: `**${step}   /   ${name.toUpperCase()}**`, size: 14, color }),
          text({ name: "Topic", text: `**${title}**`, size: 24 }),
          text({ name: "Summary", text: summary, color: secondary }),
          component({
            kind: "link",
            name: `Read about ${name}`,
            props: {
              text: `${link}  →`,
              url: docs + path,
              openInNewTab: true,
              bold: true,
              align: "left",
              size: "L",
              color,
            },
          }),
        ],
      }),
    ],
  })

const dataGuide = () =>
  guide({
    step: "01",
    name: "Data",
    title: "Connect your data",
    summary: "Bring in records from a SQL database or a REST API.",
    link: "Explore connections",
    path: "data/connecting-sql",
    color: cyan,
    tint: "#102A36",
    preview: example({
      name: "Sightings table",
      borderColor: "#356E80",
      header: "Table header",
      title: "Sightings",
      symbol: "table",
      color: cyan,
      action: { name: "Connected", icon: "check-circle", color: mint, weight: "fill" },
      rows: [
        field({ name: "Species", symbol: "text-aa", type: "Text" }),
        field({ name: "Location", symbol: "map-pin", type: "Text" }),
        field({ name: "Seen on", symbol: "calendar-blank", type: "Date" }),
      ],
    }),
  })

const designGuide = () =>
  guide({
    step: "02",
    name: "Design",
    title: "Build your screens",
    summary: "Build a form to add records and a table to browse them.",
    link: "Explore the builder",
    path: "apps/overview",
    color: blue,
    tint: "#122540",
    preview: example({
      name: "Sighting form",
      borderColor: "#3D6097",
      header: "Form header",
      title: "New sighting",
      symbol: "note-pencil",
      color: blue,
      action: { name: "Builder cursor", icon: "cursor", color: blue, size: 21, weight: "fill" },
      rows: [
        input({ symbol: "bird", value: "Herring gull" }),
        input({ symbol: "map-pin", value: "Belfast Lough" }),
        input({ symbol: "calendar-blank", value: "18 June 2026" }),
      ],
    }),
  })

const accessGuide = () =>
  guide({
    step: "03",
    name: "Access",
    title: "Set permissions",
    summary: "Assign roles to control who can view or edit records.",
    link: "Explore roles",
    path: "access-control/roles",
    color: mint,
    tint: "#102E2C",
    preview: example({
      name: "Access settings",
      borderColor: "#317362",
      header: "Roles header",
      title: "Team access",
      symbol: "shield-check",
      color: mint,
      action: { name: "Access settings", icon: "sliders-horizontal", color: secondary, size: 16 },
      rows: [
        role({
          name: "Observer",
          symbol: "binoculars",
          permission: "Can add",
          color: mint,
          fill: "#15473E",
        }),
        role({
          name: "Reviewer",
          symbol: "user-check",
          permission: "Can edit",
          color: blue,
          fill: "#213D61",
        }),
        role({
          name: "Visitor",
          symbol: "user",
          permission: "Can view",
          color: secondary,
          fill: "#2A3B51",
        }),
      ],
    }),
  })

export function createOnboardingWelcomeScreen(workspaceAppId: string): Screen {
  const introduction = container({
    name: "Introduction",
    hAlign: "center",
    styles: { "padding-top": "4px", "padding-bottom": "32px" },
    children: [
      row({
        name: "Headline",
        hAlign: "center",
        wrap: true,
        children: [
          text({ name: "Opening", text: "# Your data.", size: 24, align: "center" }),
          text({ name: "Emphasis", text: "# Your app.", size: 24, color: mint, align: "center" }),
        ],
      }),
      text({
        name: "Introduction",
        text: "Build lightweight forms and web apps on top of your existing database.",
        color: secondary,
        align: "center",
      }),
    ],
  })

  const guides = row({
    name: "Getting started",
    gap: "M",
    wrap: true,
    hAlign: "center",
    vAlign: "stretch",
    children: [dataGuide(), designGuide(), accessGuide()],
  })

  const content = container({
    name: "Welcome content",
    gap: "N",
    styles: { width: "1124px" },
    children: [introduction, guides],
  })

  return {
    showNavigation: true,
    width: "Max",
    screenBackground: background,
    routing: { route: "/", roleId: "BASIC", homeScreen: true },
    name: ONBOARDING_WELCOME_SCREEN_NAME,
    workspaceAppId,
    props: container({
      name: "Studio Native",
      gap: "N",
      children: [
        container({
          name: "Page margins",
          hAlign: "center",
          styles: {
            width: "100%",
            ...padding({ vertical: 4, horizontal: 12 }),
            "padding-bottom": "32px",
          },
          children: [content],
        }),
      ],
    }),
  }
}
