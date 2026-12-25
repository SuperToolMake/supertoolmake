<script>
import { ModalContent, Select } from "@supertoolmake/bbui"
import { builderThemeOptions, themeStore } from "@/stores/portal/theme"
</script>

<ModalContent title="Theme">
  <Select
    options={builderThemeOptions}
    bind:value={$themeStore.theme}
    placeholder={null}
    getOptionLabel={x => x.name}
    getOptionValue={x => x.id}
  />
</ModalContent>
