// Sources files from a git repository into Gatsby as File nodes.
//
// It replaces the unmaintained gatsby-source-git package. Like that package,
// it keeps a shallow clone in .cache, refreshes it on every build, then makes
// 1 File node per file that matches `patterns`. It does not make the
// GitRemote node, because nothing in this site reads it.
const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const fastGlob = require('fast-glob');
const { createFileNode } = require('gatsby-source-filesystem/create-file-node');

const run = promisify(execFile);

// Stop a stalled clone or fetch, and never wait for a credential prompt.
const GIT_TIMEOUT_MS = 5 * 60 * 1000;

const git = async (args, cwd) => {
  const { stdout } = await run('git', args, {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
    timeout: GIT_TIMEOUT_MS,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  return stdout.trim();
};

// The URL as stored in the clone. `git remote get-url` would apply any
// url.*.insteadOf rewrite from the user's git config.
const storedRemote = (localPath) =>
  git(['config', '--get', 'remote.origin.url'], localPath).catch(() => '');

const clone = async (localPath, remote, branch) => {
  fs.rmSync(localPath, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  await git([
    'clone',
    '--depth',
    '1',
    '--branch',
    branch,
    '--',
    remote,
    localPath,
  ]);
};

const syncRepo = async (localPath, remote, branch) => {
  const isClone = fs.existsSync(path.join(localPath, '.git'));
  if (!isClone || (await storedRemote(localPath)) !== remote) {
    await clone(localPath, remote, branch);
    return;
  }
  await git(['fetch', '--depth', '1', 'origin', branch], localPath);
  await git(['reset', '--hard', 'FETCH_HEAD'], localPath);
};

exports.pluginOptionsSchema = ({ Joi }) =>
  Joi.object({
    name: Joi.string().required(),
    remote: Joi.string().required(),
    branch: Joi.string().default('main'),
    patterns: Joi.alternatives()
      .try(Joi.string(), Joi.array().items(Joi.string()))
      .default('**'),
  });

exports.sourceNodes = async (
  { actions: { createNode }, store, createNodeId, reporter },
  { name, remote, branch, patterns }
) => {
  const localPath = path.join(
    store.getState().program.directory,
    '.cache',
    'gatsby-source-git',
    name
  );

  try {
    await syncRepo(localPath, remote, branch);
  } catch (error) {
    return reporter.panic(`Could not sync ${remote} into ${localPath}`, error);
  }

  const files = await fastGlob(patterns, { cwd: localPath, absolute: true });
  if (files.length === 0) {
    return reporter.panic(
      `No files in ${remote} (${branch}) match ${JSON.stringify(patterns)}`
    );
  }

  await Promise.all(
    files.map(async (file) => {
      const fileNode = await createFileNode(file, createNodeId, {
        name,
        path: localPath,
      });
      return createNode(fileNode, { name: 'gatsby-source-filesystem' });
    })
  );
};
