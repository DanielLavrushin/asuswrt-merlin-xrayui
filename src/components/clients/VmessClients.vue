<template>
  <table class="FormTable SettingsTable tableApi_table" v-if="clients">
    <thead>
      <tr>
        <td :colspan="span">Clients</td>
      </tr>
    </thead>
    <tbody>
      <tr class="row_title">
        <th>Id</th>
        <th>Email</th>
        <th v-if="securities.length">Security</th>
        <th></th>
      </tr>
      <tr class="row_title">
        <td>
          <input v-model="newClient.id" maxlength="36" class="input_20_table" placeholder="Unique Id" />
        </td>
        <td>
          <input v-model="newClient.email" type="text" class="input_20_table" placeholder="Email" />
        </td>
        <td style="min-width: 120px" v-if="securities.length">
          <select v-model="newClient.security" class="input_12_table">
            <option v-for="opt in securities" :value="opt" :key="opt">{{ opt }}</option>
          </select>
        </td>
        <td>
          <button type="button" :aria-label="$t('labels.add')" :title="$t('labels.add')" class="add_btn" @click.prevent="addClient"></button>
        </td>
      </tr>
      <tr v-if="!clients.length" class="data_tr">
        <td :colspan="span" style="color: var(--x-accent)">No clients registered</td>
      </tr>
      <tr v-for="(client, index) in clients" :key="index" class="data_tr">
        <td>{{ client.id }}</td>
        <td>{{ client.email }}</td>
        <td v-if="securities.length">{{ client.security || 'auto' }}</td>
        <td>
          <qr v-if="mode != 'outbound'" ref="modalQr" :client="client" :proxy="proxy"></qr>
          <button type="button" @click.prevent="editClient(client, index)" :aria-label="$t('labels.edit')" :title="$t('labels.edit')" class="button_gen button_gen_small">&#8494;</button>
          <button type="button" @click.prevent="removeClient(client)" :aria-label="$t('labels.delete')" :title="$t('labels.delete')" class="button_gen button_gen_small">&#10005;</button>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script lang="ts">
  import { computed, defineComponent, ref } from 'vue';
  import engine from '@/modules/Engine';
  import { XrayVmessClientObject } from '@/modules/ClientsObjects';
  import { coreSupports } from '@/modules/CoreVersion';
  import Qr from './QrCodeClient.vue';

  import modal from '@main/Modal.vue';

  export default defineComponent({
    name: 'VmessClients',
    components: {
      Qr,
      modal
    },
    props: {
      proxy: {
        type: Object as () => any,
        required: true
      },
      clients: Array<XrayVmessClientObject>,
      mode: String
    },

    setup(props) {
      const editingIndex = ref<number | null>(null);
      const clients = ref<XrayVmessClientObject[]>(props.clients ?? []);
      const newClient = ref<XrayVmessClientObject>(new XrayVmessClientObject());
      newClient.value.id = engine.uuid();
      const modalQr = ref();

      const mode = ref(props.mode);
      switch (mode.value) {
        case 'outbound':
          break;
        default:
          break;
      }

      const span = mode.value == 'outbound' ? 4 : 3;

      const resetNewForm = () => {
        newClient.value.id = engine.uuid();
        newClient.value.email = '';
        newClient.value.security = 'auto';
      };

      const removeClient = (client: XrayVmessClientObject) => {
        if (!confirm('Are you sure you want to remove this client?')) return;
        clients.value.splice(clients.value.indexOf(client), 1);
      };

      const addClient = () => {
        let client = new XrayVmessClientObject();
        client.id = newClient.value.id;
        client.email = newClient.value.email;
        client.security = newClient.value.security;
        if (!client.email) {
          alert('Email is required');
          return;
        }
        if (!client.id) {
          alert('Id is required');
          return;
        }
        clients.value.push(client);
        resetNewForm();
      };

      const editClient = (client: XrayVmessClientObject, index: number) => {
        newClient.value.id = client.id;
        newClient.value.email = client.email;
        newClient.value.security = client.security;
        editingIndex.value = index;
        clients.value.splice(clients.value.indexOf(client), 1);
      };

      // Xray 26.7.11 and later silently use auto for none/zero, so they are offered only to older cores.
      const securities = computed(() => {
        if (mode.value != 'outbound') return [];
        return ['aes-128-gcm', 'chacha20-poly1305', 'auto', ...(coreSupports('vmessPlainSecurity') ? ['none', 'zero'] : [])];
      });

      return {
        securities,
        span,
        clients,
        newClient,
        modalQr,
        editClient,
        removeClient,
        addClient
      };
    }
  });
</script>
