import React, { useEffect, useState } from 'react';

const value = (item) => item ?? '—';
const counterLabels = { bytes: 'Bytes', packets: 'Packets', errors: 'Errors', dropped: 'Drops' };

function Counters({ counters }) {
  return Object.entries(counterLabels).map(([key, label]) => (
    <div key={key}>{label} {value(counters[key])}</div>
  ));
}

export function LinuxNetwork() {
  const [snapshot, setSnapshot] = useState(null);
  const [status, setStatus] = useState('Connecting…');

  useEffect(() => {
    let socket;
    let retry;
    let stopped = false;
    let delay = 1000;
    function connect() {
      socket = new WebSocket(`wss://${window.location.host}/api/linux/updates`);
      socket.onmessage = ({ data }) => {
        if (stopped) return;
        const frame = JSON.parse(data);
        if (frame.type === 'network.snapshot') {
          delay = 1000;
          setSnapshot(frame.data);
          setStatus('Live');
        } else if (frame.type === 'network.unavailable') {
          setStatus('Live network data unavailable');
        }
      };
      socket.onclose = ({ code }) => {
        if (stopped) return;
        if (code === 1008) {
          window.dispatchEvent(new Event('session-ended'));
          return;
        }
        setStatus('Disconnected. Reconnecting…');
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 15000);
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket?.close();
    };
  }, []);

  return <>
    <p role="status">{status}{snapshot && status !== 'Live' && ' · Showing last snapshot'}</p>
    {snapshot && <>
      <p>Last collected {new Date(snapshot.collectedAt).toLocaleTimeString()}</p>
      <h2>Interfaces</h2>
      <div className="network-table"><table>
        <thead><tr>{['Interface', 'Admin state', 'Link state', 'IP addresses', 'MAC address', 'Receive', 'Transmit'].map(
          (label) => <th key={label} scope="col">{label}</th>,
        )}</tr></thead>
        <tbody>{snapshot.interfaces.map((link) => <tr key={link.index}>
          <th scope="row">{link.name}</th>
          <td>{link.adminUp === null ? '—' : link.adminUp ? 'Up' : 'Down'}</td>
          <td>{value(link.state)}</td>
          <td>{link.addresses.length ? link.addresses.map(({ address, prefixLength }) => (
            <div key={`${address}/${prefixLength}`}>{address}/{prefixLength}</div>
          )) : '—'}</td>
          <td>{value(link.mac)}</td>
          <td><Counters counters={link.rx} /></td>
          <td><Counters counters={link.tx} /></td>
        </tr>)}</tbody>
      </table></div>
      <h2>Routes</h2>
      <div className="network-table"><table>
        <thead><tr>{['Family', 'Destination', 'Table', 'Type', 'Gateway', 'Interface', 'Metric', 'Next hops'].map(
          (label) => <th key={label} scope="col">{label}</th>,
        )}</tr></thead>
        <tbody>{snapshot.routes.map((route, index) => <tr key={index}>
          <td>{route.family}</td><td>{route.destination}</td><td>{route.table}</td><td>{route.type}</td>
          <td>{value(route.gateway)}</td><td>{value(route.device)}</td><td>{value(route.metric)}</td>
          <td>{route.nextHops.length ? route.nextHops.map((hop, hopIndex) => (
            <div key={hopIndex}>{[hop.gateway, hop.device, hop.weight === null ? null : `weight ${hop.weight}`].filter(Boolean).join(' · ')}</div>
          )) : '—'}</td>
        </tr>)}</tbody>
      </table></div>
    </>}
  </>;
}
