import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,useLocation} from 'react-router-dom';
import {Link,usePreviewNavigate} from '../../src/components/PreviewNavigation';
import {PreviewRouteReadinessProvider,usePreviewRouteReadiness} from '../../src/components/PreviewRouteReadiness';
import PreviewRouteTransition from '../../src/components/PreviewRouteTransition';
import PreviewPanelTransition from '../../src/components/PreviewPanelTransition';
import useDelayedPending from '../../src/hooks/useDelayedPending';
import useCalmScroll from '../../src/hooks/useCalmScroll';
function Page(){const loc=useLocation(),r=usePreviewRouteReadiness()!;const [loaded,setLoaded]=useState(false);useEffect(()=>{setTimeout(()=>{setLoaded(true);r.settle(loc.pathname==='/review'?'error':'ready');},new URLSearchParams(loc.search).has('slow')?350:80);},[]);return <section data-loaded={loaded} style={{height:loaded?2400:200}}><p data-page>{loc.pathname}</p><div id="target" style={{marginTop:1000}}>Anchor</div></section>}
function Content(){const loc=useLocation(),r=usePreviewRouteReadiness()!,nav=usePreviewNavigate();const [pending,setPending]=useState(false),[panel,setPanel]=useState('a');const indicator=useDelayedPending(pending);useCalmScroll(true,'fixture',r.presentation);return <div data-ui-preview="calm"><nav style={{position:'fixed',top:0,zIndex:20,background:'white'}}><Link to="/?slow=1">A slow</Link><Link to="/today">B</Link><Link to="/review">C error</Link><button onClick={()=>nav('/?slow=1')}>A again</button><button onClick={()=>{setPending(true);setTimeout(()=>setPending(false),80)}}>Fast</button><button onClick={()=>{setPending(true);setTimeout(()=>setPending(false),500)}}>Slow pending</button><span data-indicator>{indicator?'waiting':''}</span><button onClick={()=>setPanel(panel==='a'?'b':'a')}>Panel</button></nav><PreviewPanelTransition active identity={panel}><audio id="synthetic-audio" preload="none"/><p>{panel}</p></PreviewPanelTransition><PreviewRouteTransition active mode="calm" pathname={loc.pathname} presentation={r.presentation}><Routes><Route path="*" element={<Page key={loc.pathname}/>}/></Routes></PreviewRouteTransition></div>}
function Root(){const loc=useLocation();return <PreviewRouteReadinessProvider pathname={loc.pathname}><Content/></PreviewRouteReadinessProvider>}
createRoot(document.getElementById('root')!).render(<BrowserRouter><Root/></BrowserRouter>);
