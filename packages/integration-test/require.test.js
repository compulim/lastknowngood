const { scenario } = require('@testduet/given-when-then');
const { restore } = require('lastknowngood/fn.js');
const { UnorderedSet } = require('lastknowngood/set.js');
const assert = require('node:assert');
const { afterEach, beforeEach, describe, it } = require('node:test');

scenario(
  'simple',
  bdd => {
    bdd
      .given('a populated Set', () => new UnorderedSet([1]))
      .and('an element is added', set => {
        set.add(2);

        return set;
      })
      .when('restore is called', set => {
        restore(set);
      })
      .then('should restore', set => {
        assert.deepEqual(Array.from(set), [1]);
      });
  },
  { afterEach, beforeEach, describe, it }
);
