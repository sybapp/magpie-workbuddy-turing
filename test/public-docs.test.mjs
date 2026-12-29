import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import test from "node:test"

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replaceAll("\r\n", "\n")
const repo = "wscffaa/magpie-workbuddy-turing"
const workflow = `https://github.com/${repo}/actions/workflows/ci.yml`

// Match the actual linked image and the individual picture, so an unrelated
// hero, a sample in a comment or another badge cannot satisfy the checks.
function attr(tag, key) {
  const match = tag?.match(new RegExp(`\\s${key}=["']([^"']+)["']`, "i"))
  assert.ok(match, `missing ${key} on ${tag}`)
  return match[1].replaceAll("&amp;", "&")
}

for (const [file, other, label, arch, lang] of [
  ["README.md", "README.zh.md", "中文", "arch", "en"],
  ["README.zh.md", "README.md", "English", "arch-zh", "zh-CN"],
]) {
  const page = read(file).replace(/<!--[\s\S]*?-->/g, "")
  const header = page.split(/^## /m)[0]

  test(`${file} switches directly to ${other}`, () => {
    const links = [...header.matchAll(/<a\s[^>]*>\s*(English|中文)\s*<\/a>/g)]
    assert.equal(links.length, 1)
    assert.equal(links[0][1], label)
    assert.equal(attr(links[0][0], "href"), other)
  })

  test(`${file} shows the live main push badge for this repository`, () => {
    const badges = [...header.matchAll(/(<a\s[^>]*>)\s*(<img\s[^>]*>)\s*<\/a>/g)]
      .filter(([, link, image]) => link.includes("/actions/workflows/") || image.includes("github/actions/workflow/status/"))
    assert.equal(badges.length, 1)
    const [, link, image] = badges[0]
    const target = new URL(attr(link, "href"))
    assert.equal(target.origin + target.pathname, workflow)
    assert.deepEqual(target.searchParams.getAll("query"), ["branch:main event:push"])
    assert.match(read(".github/workflows/ci.yml"), /^name: CI$/m)
    const badge = new URL(attr(image, "src"))
    assert.equal(badge.origin + badge.pathname, `https://img.shields.io/github/actions/workflow/status/${repo}/ci.yml`)
    const params = { branch: "main", event: "push", style: "flat-square", label: "CI (main)" }
    for (const [key, value] of Object.entries(params)) {
      assert.deepEqual(badge.searchParams.getAll(key), [value], key)
    }
    assert.match(attr(image, "alt"), /main/)
  })

  test(`${file} has localized, distinct diagrams and a light fallback`, () => {
    const pictures = [...page.matchAll(/<picture>([\s\S]*?)<\/picture>/g)].filter(([html]) => html.includes("/arch-"))
    assert.equal(pictures.length, 1)
    const tags = pictures[0][1].match(/<(?:source|img)\s[^>]*>/g)
    assert.equal(tags.length, 3)
    const prefix = `.github/assets/${arch}`
    const diagrams = ["dark", "light"].map((theme, i) => {
      const src = `${prefix}-${theme}.svg`
      assert.match(tags[i], /^<source\s/)
      assert.equal(attr(tags[i], "media"), `(prefers-color-scheme: ${theme})`)
      assert.equal(attr(tags[i], "srcset"), src)
      const svg = read(src)
      assert.equal(attr(svg, "lang"), lang)
      assert.equal(attr(svg, "role"), "img")
      assert.equal(attr(svg, "aria-labelledby"), "title desc")
      assert.match(svg, /<title id="title">[^<]+<\/title>/)
      assert.match(svg, /<desc id="desc">[^<]+<\/desc>/)
      assert.match(svg, lang === "en" ? />Experimental</ : />实验性支持</)
      assert.doesNotMatch(svg, /<!(?:doctype|entity)|<\?|<(?:script|foreignObject|image|use|style|a|animate|set)\b|\b(?:href|src|on\w+)\s*=|url\s*\(/i)
      return svg
    })
    assert.notEqual(diagrams[0], diagrams[1])
    assert.match(tags[2], /^<img\s/)
    assert.equal(attr(tags[2], "src"), `${prefix}-light.svg`)
    assert.match(attr(tags[2], "alt"), lang === "en" ? /experimental Windows x64/i : /Windows x64 为实验性/)
  })
}

test("preserve the shared upstream MIT text and local attribution in the distribution", () => {
  const pkg = JSON.parse(read("package.json"))
  assert.equal(pkg.license, "MIT")
  const notices = read("THIRD_PARTY_NOTICES.md")
  for (const file of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) assert.ok(pkg.files.includes(file), file)
  for (const [version, revision] of [
    ["0.2.91", "f8350d407943e4ce5fc2c49ff3f3b46a9006d26e"],
    ["0.2.92", "bab2d78ed4e94d31565ef9caf7a1a8e1387e3d4e"],
  ]) {
    assert.ok(notices.split("\n").some(line => line.includes(version) &&
      line.includes(`https://github.com/magpie-community/plugins/blob/${revision}/LICENSE`)), version)
  }
  // The two pinned upstream LICENSE files are identical. Remove only our
  // two existing credit lines before checking the entire upstream text.
  const license = read("LICENSE")
  assert.ok(notices.includes("Copyright (c) 2026 magpie-community contributors"))
  const credits = [
    "Copyright (c) 2026 wscffaa (Turing Shield macOS shim & isolated worker integration)",
    "Copyright (c) magpie-community contributors (@magpie-community/opencode-workbuddy-auth)",
  ]
  for (const credit of credits) assert.ok(license.includes(credit))
  const upstream = license.split("\n").filter(line => !credits.includes(line)).join("\n")
  assert.equal(createHash("sha256").update(upstream).digest("hex"),
    "5e8730b694ba31696dd68d693f8bf5e2c75f7e40fd5f6fbc3f067cf9490b24fb")
})
