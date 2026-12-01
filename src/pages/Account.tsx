import React from 'react';
import TelegramSettings from '../components/telegram/TelegramSettings';
import {useAuth} from '../AuthContext';

export default function Account(){
 const {user}=useAuth();
 return <main className="mx-auto max-w-2xl min-w-0 space-y-5"><section><p className="font-mono text-xs text-natural-sage">Settings</p><h1 className="mt-1 text-3xl font-bold">Your reading delivery</h1></section>{user&&<TelegramSettings key={user.id} owner={user.id}/>}</main>;
}
