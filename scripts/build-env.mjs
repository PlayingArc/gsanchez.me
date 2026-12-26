// The environment the demo builds run in. They run another repo's code and all its dependencies',
// so they get what a build needs and none of the tokens in this shell, nor its SSH agent (the
// repos are cloned over HTTPS).
const KEEP = ['PATH', 'HOME', 'USER', 'SHELL', 'TMPDIR', 'LANG', 'LC_ALL', 'TERM'];

export const buildEnv = () => Object.fromEntries(KEEP.flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])));
