/**
 * Node canvas entry points that are built but hidden from the chrome.
 *
 * Flip a flag to bring the entry back; the code behind it stays compiled and tested.
 */

/** Top-right Flow Agent button and its right-hand drawer. */
export const FLOW_AGENT_ENABLED = false;

/**
 * Entry points that create a Playlist node (selection toolbar). Existing playlist nodes still
 * render and still open the legacy playlist editor; the film timeline replaces new playlists.
 */
export const PLAYLIST_CREATION_ENABLED = false;
