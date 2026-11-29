import {Link} from 'react-router-dom'
import {useStory} from './context'
import {NARRATIVE_ENABLED} from './types'
export function NarrativeEntry(){const {data}=useStory();return NARRATIVE_ENABLED&&data?.enabled?<Link className="secondary button" to="/story">Histoire</Link>:null}
