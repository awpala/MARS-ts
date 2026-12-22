<script lang="ts">
  import type { RunState } from '../../RunController.js';
  /** Parent-resolved desktop status; this component owns presentation only. */
  type Props = {
    /** Required current-view filename or empty-state message, resolved by the caller. */
    filename: string;
    /** Optional parent-resolved filename annotation; defaults to no prefix and stays regular weight. */
    filenamePrefix?: string;
    /** Required editor caret position, or null when the source editor is not focused in Edit. */
    position: {
      /** One-based source line containing the selection start. */
      line: number;
      /** One-based UTF-16 column within the source line. */
      column: number;
    } | null;
    /** Lower-right acknowledgment of modes active in the current source. */
    editorFeedback: string;
    /** Required execution status from the controller snapshot, or null to hide the right-side annotation. */
    status: RunState['status'] | null;
    /** Required parent-owned breakpoint activation flag; false adds the suspension annotation. */
    breakpointsEnabled: boolean;
  };
  let {
    filename,
    filenamePrefix = '',
    position,
    status,
    breakpointsEnabled,
    editorFeedback
  }: Props = $props();
</script>

<!-- @component Desktop footer showing the current filename, caret position, active editor commands, and execution status supplied by its parent. -->
<footer data-testid="desktop-footer">
  <span data-testid="footer-source"
    >{filenamePrefix}<strong data-testid="footer-filename">{filename}</strong></span
  >
  <span data-testid="footer-position"
    >{position ? `Line ${position.line}, Column ${position.column}` : ''}</span
  >
  <span class={['flex flex-wrap justify-end', editorFeedback && 'gap-x-3']}>
    {#if status !== null}<output aria-label="Execution status"
        >Status: <strong data-testid="execution-status-value">{status}</strong>{!breakpointsEnabled
          ? ' — breakpoints suspended'
          : ''}</output
      >{/if}
    <span role="status" aria-label="Editor input mode">{editorFeedback}</span>
  </span>
</footer>

<style>
  footer {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 2px 8px;
    border-top: 1px solid var(--theme-border, #aaa);
    font-size: 11px;
  }
</style>
