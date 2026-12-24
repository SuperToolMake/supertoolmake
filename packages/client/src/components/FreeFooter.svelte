<script lang="ts">
import { Link } from "@supertoolmake/bbui"

export let background: string | undefined = undefined
</script>

<div
  class="free-footer"
  class:adaptive={background}
  style:--footer-background={background}
>
  <div class="foss">Free and open source</div>
  <Link href="https://github.com/SuperToolMake/supertoolmake" target="_blank">
    Made with <span>SuperToolMake</span>
  </Link>
</div>

<style>
  .free-footer {
    min-height: 51px;
    flex: 0 0 auto;
    padding: 16px 20px;
    border-top: 1px solid var(--spectrum-global-color-gray-300);
    background: var(--spectrum-alias-background-color-primary);
    display: flex;
    justify-content: space-between;
  }
  .free-footer :global(.spectrum-Link) {
    text-decoration: none;
    color: var(--spectrum-global-color-gray-900);
    transition: color 130ms ease-out;
  }
  .free-footer :global(.spectrum-Link):hover {
    color: var(--spectrum-global-color-blue-400);
  }
  @supports (color: contrast-color(white)) {
    .free-footer.adaptive {
      background-color: var(--footer-background);
      color: contrast-color(var(--footer-background));
      border-top-color: color-mix(in srgb, currentColor 14%, transparent);
    }
    .free-footer.adaptive :global(.spectrum-Link) {
      color: inherit;
    }
    .free-footer.adaptive :global(.spectrum-Link):hover {
      text-decoration: underline;
    }
  }
  span {
    font-weight: bold;
  }
  .foss {
    font-size: small;
    font-style: italic !important;
  }
</style>
