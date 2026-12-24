// The environment the demo builds run in. They run another repo's install scripts and all its
// dependencies' code, so they get what a build needs and none of the tokens in this shell.
const KEEP = ['PATH', 'HOME', 'USER', 'SHELL', 'TMPDIR', 'LANG', 'LC_ALL', 'TERM', 'SSH_AUTH_SOCK'];

export const buildEnv = () => Object.fromEntries(KEEP.flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])));
