<script>
import { Body } from "@supertoolmake/bbui"

export let title
export let disabled
export let large = false
</script>

<button type="button" on:click {disabled} class="option" class:large>
  <div class="header">
    <div class="icon">
      <slot />
    </div>
    <Body size="S" color="var(--spectrum-global-color-gray-900)">{title}</Body>
  </div>
</button>

<style>
  .option {
    color: inherit;
    font: inherit;
    text-align: left;
    background-color: var(--background);
    border: 0.5px solid var(--spectrum-global-color-gray-200);
    padding: 10px 16px;
    border-radius: 8px;
    cursor: pointer;
  }

  .option :global(label) {
    cursor: pointer;
  }

  .option:hover {
    background-color: var(--background-alt);
  }

  .header {
    display: flex;
    align-items: center;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    margin-right: 8px;
  }

  .header :global(p) {
    margin: 0;
  }

  .option:disabled {
    opacity: 0.5;
    pointer-events: none;
  }

  .large {
    padding: 20px 24px;
  }

  .large :global(p) {
    font-size: 1rem;
  }
</style>
