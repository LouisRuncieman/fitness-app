<script setup lang="ts">
import { computed } from 'vue'
import { emptyMove, type Circuit, type Move } from '../log/circuit'
import { formatDate } from '../program/program'
import NameSearch from './NameSearch.vue'

/** Moves done one after the other, and how many times round. */
const props = defineProps<{ circuit: Circuit; date: string; names: string[]; disabled: boolean }>()
const emit = defineEmits<{ change: [circuit: Circuit]; save: []; cancel: [] }>()

const named = computed(() => props.circuit.moves.filter(({ name }) => name.trim()).length)
/** Something typed for a move that has no name would be lost. */
const isUnnamed = computed(() => props.circuit.moves.some(({ name, amount, weight }) => !name.trim() && (amount.trim() || weight.trim())))
const canSave = computed(() => named.value >= 2 && !isUnnamed.value && /^\d+$/.test(props.circuit.rounds.trim()))

function cancel() {
  const isTyped = props.circuit.moves.some(({ name, amount, weight }) => name || amount || weight)
  if (!isTyped || confirm('Throw this circuit away?')) emit('cancel')
}

const valueOf = (event: Event) => (event.target as HTMLInputElement).value
const setMove = (index: number, change: Partial<Move>) =>
  emit('change', { ...props.circuit, moves: props.circuit.moves.map((move, i) => (i === index ? { ...move, ...change } : move)) })
</script>

<template>
  <form aria-label="New circuit" class="mt-4 space-y-4 border-t border-line pt-4" @submit.prevent="canSave && emit('save')">
    <h3 class="font-semibold">Circuit or superset</h3>
    <label class="field-label">
      Rounds
      <input class="field" :value="circuit.rounds" :readonly="disabled" inputmode="numeric" autocomplete="off" @input="emit('change', { ...circuit, rounds: valueOf($event) })" />
    </label>
    <fieldset v-for="(move, index) in circuit.moves" :key="index" class="space-y-2 rounded-2xl border-2 border-line p-3">
      <legend class="sr-only">Move {{ index + 1 }}</legend>
      <NameSearch :label="`Move ${index + 1}`" :name="move.name" :names="names" :disabled="disabled" @change="setMove(index, { name: $event })" />
      <div class="grid grid-cols-[2fr_1fr] gap-3">
        <label class="field-label">
          Reps, time or distance
          <input class="field" :value="move.amount" :readonly="disabled" autocomplete="off" placeholder="10" @input="setMove(index, { amount: valueOf($event) })" />
        </label>
        <label class="field-label">
          Weight
          <input class="field" :value="move.weight" :readonly="disabled" inputmode="decimal" autocomplete="off" placeholder="kg" @input="setMove(index, { weight: valueOf($event) })" />
        </label>
      </div>
      <button v-if="circuit.moves.length > 2" type="button" class="press min-h-12 text-sm font-semibold underline" :disabled="disabled" @click="emit('change', { ...circuit, moves: circuit.moves.filter((_, i) => i !== index) })">Remove move {{ index + 1 }}</button>
    </fieldset>
    <button type="button" class="button-quiet w-full" :disabled="disabled" @click="emit('change', { ...circuit, moves: [...circuit.moves, emptyMove()] })">Add a move</button>
    <p v-if="circuit.date !== date">This will be logged for {{ formatDate(circuit.date) }}, the day you started it on.</p>
    <p v-if="!canSave" class="text-sm text-muted">{{ isUnnamed ? 'Give every move a name.' : 'Give the rounds and at least two moves.' }}</p>
    <div class="flex gap-3">
      <button class="button flex-1" :disabled="disabled || !canSave">Save</button>
      <button type="button" class="button-quiet" :disabled="disabled" @click="cancel">Cancel</button>
    </div>
  </form>
</template>
