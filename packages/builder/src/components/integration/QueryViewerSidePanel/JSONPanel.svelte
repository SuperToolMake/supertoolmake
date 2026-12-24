<script lang="ts">
export let data: unknown
</script>

<pre>{JSON.stringify(data, null, 2)}</pre>

<style>
  pre {
    font: 13px/1.5 var(--font-mono);
    color: var(--ink);
    padding: 12px 16px;
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
