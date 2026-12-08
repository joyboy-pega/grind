// 5. Remove Duplicates from Sorted Array
#include <iostream>
#include <vector>
using namespace std;

int removeDuplicates(vector<int>& arr) {
    if (arr.empty()) return 0;
    int i = 0;
    for (int j = 1; j < (int)arr.size(); j++) {
        if (arr[j] != arr[i]) {
            i++;
            arr[i] = arr[j];
        }
    }
    return i + 1;
}

int main() {
    vector<int> arr = {1, 1, 2, 2, 3, 4, 4};
    int k = removeDuplicates(arr);
    for (int i = 0; i < k; i++) cout << arr[i] << " ";
    cout << "\n";
    return 0;
}
