// Confidential integration previews require explicit launch approval; normal branches keep building.
const gated=process.env.VERCEL_GIT_COMMIT_REF==='feat/narrative-v1.2'&&process.env.GRIND_NARRATIVE_PREVIEW_APPROVED!=='true'
process.exitCode=gated?0:1
