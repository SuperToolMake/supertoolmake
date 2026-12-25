<script lang="ts">
import { PublishResourceState } from "@supertoolmake/types"

export let status: PublishResourceState
export let loading: boolean = false

const statusDisplayName: Record<PublishResourceState, string> = {
  [PublishResourceState.PUBLISHED]: "Live",

  [PublishResourceState.DISABLED]: "Off",
}
</script>

<div
  class="status"
  class:published={status === PublishResourceState.PUBLISHED}
  class:disabled={status === PublishResourceState.DISABLED}
  class:loading
>
  {statusDisplayName[status]}
</div>

<style>
  .status {
    padding: 2px 6px 2px 18px;
    border-radius: 8px;
    display: inline;
    color: white;
    position: relative;
    text-transform: capitalize;
    background: var(--color);

    &.published {
      --color: #004c2e;
      border: 1px solid #005d39;
    }

    &.unpublished {
      --color: var(--spectrum-global-color-orange-100);
      border: 1px solid var(--spectrum-global-color-gray-400);
    }

    &.disabled {
      --color: var(--spectrum-global-color-gray-300);
      border: 1px solid var(--spectrum-global-color-gray-400);
    }

    &::after {
      content: " ";
      display: block;
      width: 8px;
      height: 8px;
      background: var(--color);
      filter: brightness(3);
      border-radius: 50%;
      position: absolute;
      left: 6px;
      top: 50%;
      transform: translateY(-50%);
    }
  }
  :global(html.spectrum--light) .status.published {
    --color: #dcf5e9;
    color: var(--larus-green);
    border-color: #b6e4d0;
  }
  :global(html.spectrum--light) .status.published::after {
    background: #21835d;
    filter: none;
  }
  :global(html.spectrum--light) .status.disabled {
    color: var(--grey-8);
  }
  .loading {
    opacity: 0.5;
    pointer-events: none;
  }
</style>
