import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,useLocation} from 'react-router-dom';
import {AuthProvider,useAuth} from '../../src/AuthContext';
import {OnboardingProvider} from '../../src/onboarding';
import Library from '../../src/pages/Library';
import Today from '../../src/pages/Today';
import {PreviewRouteReadinessProvider,usePreviewRouteReadiness} from '../../src/components/PreviewRouteReadiness';
import {Link} from '../../src/components/PreviewNavigation';
import useCalmScroll from '../../src/hooks/useCalmScroll';
import {libraryCache} from '../../src/routeDataCache';
import {api} from '../../src/api';
Object.assign(window,{libraryCache,api});
function Content(){const loc=useLocation(),r=usePreviewRouteReadiness()!,auth=useAuth();useCalmScroll(true,auth.user?.id??null,r.presentation);return <><nav style={{position:'fixed',top:0,zIndex:100,background:'white'}}><Link to="/">Shelf</Link><Link to="/today">Today route</Link><a href="#" onClick={e=>{e.preventDefault();history.pushState({},'', '/today?uiPreview=nousa');dispatchEvent(new PopStateEvent('popstate'));}}>Refresh mode</a><a href="#" onClick={e=>{e.preventDefault();history.pushState({},'', '/today?uiPreview=calm');dispatchEvent(new PopStateEvent('popstate'));}}>Calm mode</a><button onClick={()=>auth.logout().catch(()=>{})}>Logout fixture</button><span data-user>{auth.user?.id??'signed-out'}</span></nav><div style={{paddingTop:40}}>{!auth.loading&&<Routes><Route path="/" element={<Library/>}/><Route path="/today" element={<Today/>}/><Route path="/books/:id" element={<Detail/>}/></Routes>}</div></>}
function Detail(){const loc=useLocation(),r=usePreviewRouteReadiness()!;React.useEffect(()=>{r.settle('ready')},[]);return <div style={{height:2400}}>Detail fixture<Link to="/" state={{calmReturnKey:loc.state?.calmReturnKey,calmReturnPath:'/'}}>Explicit shelf</Link></div>}
function Root(){const loc=useLocation();return <PreviewRouteReadinessProvider pathname={loc.pathname}><Content/></PreviewRouteReadinessProvider>}
createRoot(document.getElementById('root')!).render(<BrowserRouter><AuthProvider><OnboardingProvider><Root/></OnboardingProvider></AuthProvider></BrowserRouter>);
