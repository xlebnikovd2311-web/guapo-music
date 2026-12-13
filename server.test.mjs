import assert from 'node:assert/strict'
import {archiveQuery,archiveFiles} from './server.mjs'
assert.match(archiveQuery('russian hip hop'),/advancedsearch\.php/)
assert.equal(archiveQuery(''), '')
const base={metadata:{identifier:'clean-item',mediatype:'audio',licenseurl:'https://creativecommons.org/licenses/by/4.0/',title:'Album',creator:'Artist'},files:[{name:'track.mp3',size:'3500000',length:'180',title:'Track',artist:'Artist'},{name:'private.mp3',size:'4000000',length:'180',private:true,title:'Leak',artist:'Artist'},{name:'violent.mp3',size:'3000000',length:'180',title:'Cartel executions',artist:'Artist'}]}
const tracks=archiveFiles('clean-item',base)
assert.equal(tracks.length,1)
assert.equal(tracks[0].title,'Track')
assert.deepEqual(archiveFiles('other-item',base),[])
assert.deepEqual(archiveFiles('clean-item',{...base,metadata:{...base.metadata,licenseurl:'https://creativecommons.org/licenses/by-nc/4.0/'}}),[])
console.log('Archive checks passed')
