const test = require('ava');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { sourceNodes } = require('./gatsby-node');

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, stdio: 'pipe' }).toString().trim();

// A local "remote" repo with a profile folder, a badge and a file that the
// patterns must skip.
const makeRemote = (root) => {
  const remote = path.join(root, 'remote');
  fs.mkdirSync(path.join(remote, 'Bob-Northwind'), { recursive: true });
  fs.mkdirSync(path.join(remote, 'badges'));
  fs.writeFileSync(path.join(remote, 'Bob-Northwind', 'Bob-Northwind.md'), 'a');
  fs.writeFileSync(path.join(remote, 'badges', 'badge.png'), 'b');
  fs.writeFileSync(path.join(remote, 'README.md'), 'c');
  git(remote, 'init', '-q', '-b', 'main');
  git(remote, 'add', '-A');
  git(
    remote,
    '-c',
    'user.name=test',
    '-c',
    'user.email=test@example.com',
    'commit',
    '-q',
    '-m',
    'init'
  );
  return remote;
};

const commitAll = (remote, message) => {
  git(remote, 'add', '-A');
  git(
    remote,
    '-c',
    'user.name=test',
    '-c',
    'user.email=test@example.com',
    'commit',
    '-q',
    '-m',
    message
  );
};

const setup = (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'source-git-'));
  t.teardown(() => fs.rmSync(root, { recursive: true, force: true }));
  const site = path.join(root, 'site');
  fs.mkdirSync(site);
  const remote = makeRemote(root);
  const nodes = [];
  const panics = [];
  const api = {
    actions: { createNode: (node) => nodes.push(node) },
    store: { getState: () => ({ program: { directory: site } }) },
    createNodeId: (seed) => `id-${seed}`,
    reporter: { panic: (message) => panics.push(message) },
  };
  const options = {
    name: 'people',
    remote: `file://${remote}`,
    branch: 'main',
    patterns: ['*-*/**', 'badges/**'],
  };
  const clonePath = path.join(site, '.cache', 'gatsby-source-git', 'people');
  return { root, remote, nodes, panics, api, options, clonePath };
};

const relativePaths = (nodes) => nodes.map((n) => n.relativePath).sort();

test('clones the repo and makes a File node for each matching file', async (t) => {
  const { nodes, panics, api, options } = setup(t);
  await sourceNodes(api, options);
  t.deepEqual(panics, []);
  t.deepEqual(relativePaths(nodes), [
    'Bob-Northwind/Bob-Northwind.md',
    'badges/badge.png',
  ]);
  t.true(nodes.every((n) => n.sourceInstanceName === 'people'));
});

test('a second run fetches the latest commit into the same clone', async (t) => {
  const { remote, nodes, panics, api, options } = setup(t);
  await sourceNodes(api, options);
  fs.rmSync(path.join(remote, 'badges', 'badge.png'));
  fs.writeFileSync(path.join(remote, 'badges', 'new.png'), 'n');
  commitAll(remote, 'swap badge');

  nodes.length = 0;
  await sourceNodes(api, options);
  t.deepEqual(panics, []);
  t.deepEqual(relativePaths(nodes), [
    'Bob-Northwind/Bob-Northwind.md',
    'badges/new.png',
  ]);
});

test('clones again when the cache folder is not a clone of the remote', async (t) => {
  const { nodes, panics, api, options, clonePath } = setup(t);
  fs.mkdirSync(clonePath, { recursive: true });
  fs.writeFileSync(path.join(clonePath, 'leftover.txt'), 'x');
  await sourceNodes(api, options);
  t.deepEqual(panics, []);
  t.is(nodes.length, 2);
  t.false(fs.existsSync(path.join(clonePath, 'leftover.txt')));
});

test('stops the build when the branch does not exist', async (t) => {
  const { nodes, panics, api, options } = setup(t);
  await sourceNodes(api, { ...options, branch: 'missing' });
  t.is(panics.length, 1);
  t.deepEqual(nodes, []);
});

test('stops the build when no file matches the patterns', async (t) => {
  const { nodes, panics, api, options } = setup(t);
  await sourceNodes(api, { ...options, patterns: 'nothing/**' });
  t.is(panics.length, 1);
  t.deepEqual(nodes, []);
});
