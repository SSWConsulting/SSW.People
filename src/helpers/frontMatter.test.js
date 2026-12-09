const test = require('ava');
const config = require('../../gatsby-config');
const { onCreateNode } = require('gatsby-transformer-remark/on-node-create');

// Run the profile front matter through gatsby-transformer-remark itself, with
// the options from gatsby-config.js.
const remarkOptions = config.plugins.find(
  (plugin) => plugin.resolve === 'gatsby-transformer-remark'
).options;

const read = async (markdown) => {
  const created = [];
  const failures = [];
  await onCreateNode(
    {
      node: {
        id: 'file-1',
        absolutePath: '/profiles/Bob-Northwind/Bob-Northwind.md',
        internal: { type: 'File', mediaType: 'text/markdown' },
      },
      loadNodeContent: async () => markdown,
      actions: {
        createNode: (node) => created.push(node),
        createParentChildLink: () => {},
      },
      createNodeId: (seed) => seed,
      createContentDigest: () => 'digest',
      reporter: { panicOnBuild: (message) => failures.push(message) },
    },
    remarkOptions
  );
  return { frontmatter: created[0] && created[0].frontmatter, failures };
};

test('reads YAML front matter', async (t) => {
  const { frontmatter, failures } = await read(
    '---\nid: "abc"\nquote: "Hi"\n---\nBody'
  );
  t.deepEqual(failures, []);
  t.is(frontmatter.id, 'abc');
  t.is(frontmatter.quote, 'Hi');
});

for (const language of ['js', 'javascript']) {
  test(`fails the build for ${language} front matter`, async (t) => {
    const { frontmatter, failures } = await read(
      `---${language}\n{ id: String(1 + 1) }\n---\nBody`
    );
    t.is(frontmatter, undefined);
    t.is(failures.length, 1);
    t.regex(failures[0], /Use YAML front matter/);
  });
}
