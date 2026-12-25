<script lang="ts">
import {
  ActionButton,
  ColorPicker,
  Label,
  Layout,
  notifications,
  PopoverAlignment,
} from "@supertoolmake/bbui"
import DetailPopover from "@/components/common/DetailPopover.svelte"
import PropertyControl from "@/components/design/settings/controls/PropertyControl.svelte"
import { DefaultAppTheme } from "@/constants"
import { appStore, themeStore } from "@/stores/builder"
import ButtonRoundnessSelect from "./ButtonRoundnessSelect.svelte"

let popover: any

export function show() {
  popover?.show()
}

export function hide() {
  popover?.hide()
}

const update = async (property: string, value: any) => {
  try {
    await themeStore.saveCustom({ [property]: value }, $appStore.appId)
  } catch {
    notifications.error("Error updating custom theme")
  }
}

$: customTheme = $themeStore.customTheme || {}
</script>

<DetailPopover
  title="Theme"
  bind:this={popover}
  align={PopoverAlignment.Right}
  width={320}
>
  <svelte:fragment slot="anchor" let:open>
    <ActionButton icon="palette" quiet selected={open} on:click={show} />
  </svelte:fragment>

  <Layout noPadding gap="S">
    <Layout noPadding gap="XS">
      <Label>Button roundness</Label>
      <ButtonRoundnessSelect
        {customTheme}
        on:change={e => update("buttonBorderRadius", e.detail)}
      />
    </Layout>
    <PropertyControl
      label="Accent color"
      control={ColorPicker}
      value={customTheme.primaryColor || DefaultAppTheme.primaryColor}
      on:change={e => update("primaryColor", e.detail)}
      props={{
        spectrumTheme: $themeStore.theme,
      }}
    />
    <PropertyControl
      label="Hover"
      control={ColorPicker}
      value={customTheme.primaryColorHover || DefaultAppTheme.primaryColorHover}
      on:change={e => update("primaryColorHover", e.detail)}
      props={{
        spectrumTheme: $themeStore.theme,
      }}
    />
  </Layout>
</DetailPopover>
