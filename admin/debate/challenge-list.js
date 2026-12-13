// Challenge list for the response editors (admin/debate/index.html, new.html
// and edit-[id].html). Load it after admin.js, which defines the Admin global
// and Admin.api. It lives here, not in admin.js, so the admin shell does not
// depend on the debate records module (debate guide, row 4).

/**
 * Merge two challenge arrays into a new array. It also writes `type` onto each
 * input item.
 * @param {Array} popularItems
 * @param {Array} academicItems
 * @returns {Array} merged array with `type` property added to each item
 */
function mergeChallenges(popularItems, academicItems) {
  const merged = [];
  if (Array.isArray(popularItems)) {
    for (const item of popularItems) {
      item.type = "popular";
      merged.push(item);
    }
  }
  if (Array.isArray(academicItems)) {
    for (const aItem of academicItems) {
      aItem.type = "academic";
      merged.push(aItem);
    }
  }
  return merged;
}

/**
 * Fetch all challenges from both kinds, drafts included, and return a merged
 * array. Each item has `type: 'popular'` or `type: 'academic'`.
 *
 * The response editors under admin/debate/ send `challenge_id: null` when the
 * stored challenge is not among the options, so the list must hold every
 * challenge. The public list routes hold published rows only and rename
 * `challenge_title`. The admin routes send plain arrays of raw rows.
 * @returns {Promise<Array>}
 */
Admin.getAllChallenges = async function () {
  const popularItems = await Admin.api.get("/popular-challenges/admin");
  const academicItems = await Admin.api.get("/academic-challenges/admin");
  return mergeChallenges(popularItems, academicItems);
};

// Exposed on Admin so admin/tests/challenge-list.test.js can call it.
Admin.mergeChallenges = mergeChallenges;
