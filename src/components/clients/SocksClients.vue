<template>
  <table class="FormTable SettingsTable tableApi_table" v-if="clients">
    <thead>
      <tr>
        <td colspan="3">Clients</td>
      </tr>
    </thead>
    <tbody>
      <tr class="row_title">
        <th>User</th>
        <th>Password</th>
        <th style="min-width: 120px"></th>
      </tr>
      <tr class="row_title">
        <td>
          <input v-model="newClient.user" class="input_25_table" placeholder="User Name" />
        </td>
        <td>
          <input v-model="newClient.pass" type="text" class="input_25_table" placeholder="Password" />
        </td>
        <td>
          <button type="button" :aria-label="$t('labels.add')" :title="$t('labels.add')" class="add_btn" @click.prevent="addClient"></button>
        </td>
      </tr>
      <tr v-if="!clients.length" class="data_tr">
        <td colspan="3" style="color: var(--x-accent)">No clients registered</td>
      </tr>
      <tr v-for="(client, index) in clients" :key="index" class="data_tr">
        <td>{{ client.user }}</td>
        <td>{{ client.pass }}</td>
        <td>
          <button type="button" @click.prevent="editClient(client, index)" :aria-label="$t('labels.edit')" :title="$t('labels.edit')" class="button_gen button_gen_small">&#8494;</button>
          <button type="button" @click.prevent="removeClient(client)" :aria-label="$t('labels.delete')" :title="$t('labels.delete')" class="button_gen button_gen_small">&#10005;</button>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script lang="ts">
  import { XrayHttpClientObject } from '@/modules/ClientsObjects';
  import { defineComponent, ref } from 'vue';

  export default defineComponent({
    name: 'SocksClients',
    components: {},
    methods: {},
    props: {
      clients: Array<XrayHttpClientObject>
    },

    setup(props) {
      const editingIndex = ref<number | null>(null);
      const clients = ref<XrayHttpClientObject[]>(props.clients ?? []);
      const newClient = ref<XrayHttpClientObject>(new XrayHttpClientObject());

      const resetNewForm = () => {
        newClient.value.user = '';
        newClient.value.pass = '';
      };

      const removeClient = (client: XrayHttpClientObject) => {
        if (!confirm('Are you sure you want to remove this client?')) return;
        clients.value.splice(clients.value.indexOf(client), 1);
      };

      const addClient = () => {
        let client = new XrayHttpClientObject();
        client.user = newClient.value.user;
        client.pass = newClient.value.pass;
        if (!client.user) {
          alert('User Name is required');
          return;
        }
        if (!client.pass) {
          alert('Password is required');
          return;
        }
        clients.value.push(client);
        resetNewForm();
      };

      const editClient = (client: XrayHttpClientObject, index: number) => {
        newClient.value.pass = client.pass;
        newClient.value.user = client.user;
        editingIndex.value = index;
        clients.value.splice(clients.value.indexOf(client), 1);
      };

      return {
        clients,
        newClient,
        editClient,
        addClient,
        removeClient
      };
    }
  });
</script>
