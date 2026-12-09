import { chunkUnits } from './retrieval';
import type { Subject } from './types';
export const processExcerpt =
  'A process moves from New to Ready when admitted. The scheduler dispatches a Ready process to Running. A Running process moves to Waiting when it requests I/O. When I/O completes, the process moves from Waiting to Ready. A Running process returns to Ready when preempted or moves to Terminated when it exits.';
export const processDiagram = `stateDiagram-v2
  direction LR
  [*] --> New
  New --> Ready: admission
  Ready --> Running: dispatch
  Running --> Waiting: I/O request
  Waiting --> Ready: I/O complete
  Running --> Ready: preemption
  Running --> Terminated: exit
  Terminated --> [*]`;
export function sampleSubject(): Subject {
  return {
    id: 'operating-systems',
    name: 'Operating Systems',
    mastery: {},
    sources: [
      {
        id: 'sample-deck',
        name: 'OS 201 · Process Management.pptx',
        type: 'pptx',
        units: 5,
        chunks: chunkUnits(
          'OS 201 · Process Management.pptx',
          'pptx',
          [
            { number: 14, heading: 'Process states', text: processExcerpt },
            {
              number: 15,
              heading: 'Context switching',
              text: 'A context switch saves the outgoing process state and restores the incoming process state. The process control block stores the program counter, registers, and scheduling information. Context switching takes CPU time.',
            },
            {
              number: 16,
              heading: 'CPU scheduling',
              text: 'First-come, first-served runs processes in arrival order. Round robin gives each Ready process a time quantum. A process that uses its quantum can be preempted and returned to the Ready queue.',
            },
            {
              number: 17,
              heading: 'Deadlock',
              text: 'Deadlock requires mutual exclusion, hold and wait, no preemption, and circular wait. Circular wait occurs when each process waits for a resource held by the next process in a cycle.',
            },
            {
              number: 18,
              heading: 'Virtual memory',
              text: 'Virtual memory maps virtual addresses to physical memory. A page table records these mappings. A page fault occurs when a process accesses a page that is absent from physical memory.',
            },
          ],
          'sample-deck',
        ),
      },
      {
        id: 'sample-notes',
        name: 'Scheduling field notes.md',
        type: 'md',
        units: 2,
        chunks: chunkUnits(
          'Scheduling field notes.md',
          'md',
          [
            {
              heading: 'Time quantum',
              text: 'A smaller time quantum raises the frequency of context switches. A longer time quantum makes round robin behave more like first-come, first-served.',
            },
            {
              heading: 'Scheduling metrics',
              text: 'The lab uses three example turnaround times: Job A: 8 ms, Job B: 11 ms, Job C: 15 ms. Turnaround time measures the time from arrival to completion.',
            },
          ],
          'sample-notes',
        ),
      },
    ],
  };
}
