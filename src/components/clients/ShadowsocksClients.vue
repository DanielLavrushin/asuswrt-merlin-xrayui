<template>
  <table class="FormTable SettingsTable tableApi_table" v-if="clients">
    <thead>
      <tr>
        <td colspan="4">Clients</td>
      </tr>
    </thead>
    <tbody>
      <tr class="row_title">
        <th>Email</th>
        <th>password</th>
        <th v-if="!is2022MultiUser">Encryption</th>
        <th></th>
      </tr>
      <tr class="row_title">
        <td>
          <input v-model="newClient.email" class="input_20_table" placeholder="Email" />
        </td>
        <td>
          <input v-model="newClient.password" type="text" class="input_20_table" placeholder="Password" />
          <button type="button" @click.prevent="regenerate()" class="button_gen button_gen_small" :aria-label="$t('labels.regenerate')" :title="$t('labels.regenerate')">&#8635;</button>
        </td>
        <td v-if="!is2022MultiUser" style="min-width: 120px">
          <select v-model="newClient.method" class="input_12_table" style="width: auto">
            <option v-for="flow in encryptions" :value="flow" :key="flow">{{ flow }}</option>
          </select>
        </td>
        <td>
          <button type="button" :aria-label="$t('labels.add')" :title="$t('labels.add')" class="add_btn" @click.prevent="addClient"></button>
        </td>
      </tr>
      <tr v-if="!clients.length" class="data_tr">
        <td colspan="4" style="color: var(--x-accent)">No clients registered</td>
      </tr>
      <tr v-for="(client, index) in clients" :key="index" class="data_tr">
        <td>{{ client.email }}</td>
        <td>{{ client.password }}</td>
        <td v-if="!is2022MultiUser">{{ client.method }}</td>
        <td>
          <qr :client="client" :proxy="proxy"></qr>
          <button type="button" @click.prevent="removeClient(client)" :aria-label="$t('labels.delete')" class="button_gen button_gen_small" :title="$t('labels.delete')">&#10005;</button>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script lang="ts">
  import { XrayOptions } from '@/modules/Options';
  import { XrayShadowsocksClientObject } from '@/modules/ClientsObjects';
  import { defineComponent, ref, computed, watch } from 'vue';
  import engine from '@/modules/Engine';
  import { duplicateSs2022Client, ss2022KeyBytes } from '@/modules/Shadowsocks2022';
  import Qr from './QrCodeClient.vue';

  export default defineComponent({
    name: 'ShadowsocksClients',
    components: {
      Qr
    },
    methods: {
      regenerate() {
        this.newClient.password = engine.generateRandomBase64(this.keyBytes);
      },

      resetNewForm() {
        this.regenerate();
        this.newClient.email = '';
        this.newClient.method = 'aes-256-gcm';
      },

      removeClient(client: XrayShadowsocksClientObject) {
        if (!confirm('Are you sure you want to remove this client?')) return;
        this.clients.splice(this.clients.indexOf(client), 1);
      },

      addClient() {
        let client = new XrayShadowsocksClientObject();
        client.password = this.newClient.password;
        client.email = this.newClient.email;
        client.method = this.is2022MultiUser ? undefined : this.newClient.method;
        if (!client.email) {
          alert('Email is required');
          return;
        }
        if (!client.password) {
          alert('Password is required');
          return;
        }
        if (this.is2022MultiUser && duplicateSs2022Client([...this.clients, client]) === client) {
          alert(this.$t('com.ApplyChecks.error_ss2022_duplicate_email', { tag: this.proxy?.tag ?? '', client: client.email }));
          return;
        }
        this.clients.push(client);
        this.resetNewForm();
      }
    },
    props: {
      clients: Array<XrayShadowsocksClientObject>,
      proxy: {
        type: Object as () => any,
        required: false
      }
    },

    setup(props) {
      const clients = ref<XrayShadowsocksClientObject[]>(props.clients ?? []);
      const newClient = ref<XrayShadowsocksClientObject>(new XrayShadowsocksClientObject());
      const keyBytes = computed(() => ss2022KeyBytes(props.proxy?.settings?.method));
      watch(keyBytes, (bytes) => (newClient.value.password = engine.generateRandomBase64(bytes)), { immediate: true });

      const is2022MultiUser = computed(() => keyBytes.value !== undefined);

      const clientEncryptions = computed(() => {
        return XrayOptions.encryptionOptions.filter((method) => !method.startsWith('2022-blake3-'));
      });

      return {
        encryptions: clientEncryptions,
        clients,
        newClient,
        keyBytes,
        proxy: props.proxy,
        is2022MultiUser
      };
    }
  });
</script>
